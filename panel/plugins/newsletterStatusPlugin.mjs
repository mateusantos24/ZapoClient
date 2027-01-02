import { randomBytes } from 'node:crypto'
import { parseMediaConnResponse } from 'zapo-js/media'
import { proto } from 'zapo-js/proto'

const STATUS_CONTEXT = {
  statusAttributions: [{ type: 9 }],
  featureEligibilities: { canBeReshared: true }
}

export function createNewsletterStatusPlugin() {
  return {
    id: 'chrysalis-newsletter-status',
    exposeAs: 'newsletterStatus',
    setup(ctx) {
      async function publish(jid, content) {
        if (!/^\d+@newsletter$/u.test(jid)) throw new Error('O destino deve ser um canal.')
        const { buildNewsletterMessageContent } = await import(
          new URL('./client/newsletter/content.js', import.meta.resolve('zapo-js')).href
        )
        const built = await buildNewsletterMessageContent({
          logger: ctx.logger,
          mediaTransfer: ctx.deps.mediaTransfer,
          getMediaConn: async () => parseMediaConnResponse(await ctx.queryWithContext('newsletter-status.media', {
            tag: 'iq',
            attrs: { to: 's.whatsapp.net', type: 'set', xmlns: 'w:m' },
            content: [{ tag: 'media_conn', attrs: {} }]
          }, 20_000), Date.now())
        }, content, { raw: STATUS_CONTEXT })

        const media = built.kind === 'media'
        if (media && (!built.mediaType || !built.upload?.handle)) {
          throw new Error('O upload do canal não retornou um identificador de mídia.')
        }
        const message = proto.Message.decode(built.plaintext)
        message.messageContextInfo = { ...message.messageContextInfo, messageSecret: randomBytes(32) }
        if (message.extendedTextMessage && !media) {
          message.extendedTextMessage.backgroundArgb = 0xff8b6990
          message.extendedTextMessage.font = 0
        }
        if (built.upload?.thumbnailDirectPath && ['image', 'video'].includes(content.type)) {
          const thumbnail = message[content.type === 'image' ? 'imageMessage' : 'videoMessage']
          thumbnail.thumbnailDirectPath = built.upload.thumbnailDirectPath
          if (built.upload.thumbnailSha256) thumbnail.thumbnailSha256 = built.upload.thumbnailSha256
        }
        const id = '3EB0' + randomBytes(12).toString('hex').toUpperCase()
        const node = {
          tag: 'status',
          attrs: { to: jid, id, type: media ? 'media' : 'text', ...(media ? { media_id: String(built.upload.handle) } : {}) },
          content: [{ tag: 'plaintext', attrs: media ? { mediatype: built.mediaType } : {}, content: proto.Message.encode(message).finish() }]
        }
        let ack
        try {
          ack = await ctx.queryWithContext('newsletter-status.publish', node, 20_000)
        } catch {
          throw new Error('Envio sem confirmação. Confira o canal antes de tentar novamente.')
        }
        if (ack?.tag !== 'ack' || ack.attrs?.id !== id) {
          throw new Error('Envio sem confirmação. Confira o canal antes de tentar novamente.')
        }
        if (ack.attrs.error) throw new Error(`O WhatsApp recusou o Status do canal (${ack.attrs.error}).`)
        return { id, message }
      }
      async function revoke(jid,id) {
        if(!/^\d+@newsletter$/.test(jid)||typeof id!=='string'||!id)throw Error('Status inválido')
        // Same admin edit as newsletter.revoke, scoped to a status stanza.
        const node={tag:'status',attrs:{to:jid,id,type:'text',edit:'8'},content:[{tag:'plaintext',attrs:{}}]}
        const ack=await ctx.queryWithContext('newsletter-status.revoke',node,20000)
        if(ack?.tag!=='ack'||ack.attrs?.id!==id||ack.attrs.error||ack.attrs.class&&ack.attrs.class!=='status')throw Error('Exclusão não confirmada')
        return {id}
      }
      return { publish,revoke }
    }
  }
}
