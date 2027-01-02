import assert from 'node:assert/strict'
import { proto } from 'zapo-js/proto'
import { encodeBinaryNode } from 'zapo-js/transport'
import { createNewsletterStatusPlugin } from '../plugins/newsletterStatusPlugin.mjs'

const sent = []
const uploads = []
let response = 'ok'
let mediaHandle = 'media-handle'
const { publish,revoke } = createNewsletterStatusPlugin().setup({
  logger: { debug() {} },
  deps: {
    mediaTransfer: {
      async uploadStream(request) {
        uploads.push(request)
        return { status: 200 }
      },
      async readResponseBytes() {
        return Buffer.from(JSON.stringify({
          url: 'https://mmg.whatsapp.net/example',
          direct_path: '/example',
          handle: mediaHandle,
          thumbnail_info: {
            thumbnail_direct_path: '/thumb',
            thumbnail_sha256: Buffer.alloc(32, 7).toString('base64')
          }
        }))
      }
    }
  },
  async queryWithContext(context, node) {
    if (context === 'newsletter-status.media') {
      return { tag: 'iq', attrs: { type: 'result' }, content: [{
        tag: 'media_conn', attrs: { auth: 'mock', ttl: '60' },
        content: [{ tag: 'host', attrs: { hostname: 'mmg.whatsapp.net' } }]
      }] }
    }
    assert.ok(encodeBinaryNode(node).length)
    sent.push(node)
    if (response === 'timeout') throw new Error('timeout')
    return { tag: 'ack', attrs: { id: node.attrs.id, ...(response === 'reject' ? { error: '403' } : {}) } }
  }
})

const jid = '123@newsletter'
await assert.rejects(publish('123@g.us', { type: 'text', text: 'Teste' }), /destino/)
await publish(jid, { type: 'text', text: 'Teste' })
const [text] = sent
assert.equal(text.tag, 'status')
assert.equal(text.attrs.type, 'text')
assert.equal(text.attrs.to, jid)
const textMessage = proto.Message.decode(text.content[0].content)
assert.equal(textMessage.messageContextInfo.messageSecret.length, 32)
const decoded = textMessage.extendedTextMessage
assert.equal(typeof decoded.backgroundArgb, 'number')
assert.equal(decoded.text, 'Teste')
assert.equal(decoded.contextInfo.statusAttributions[0].type, 9)
assert.equal(decoded.contextInfo.featureEligibilities.canBeReshared, true)

for (const [type, mimetype] of [['image', 'image/jpeg'], ['video', 'video/mp4'], ['audio', 'audio/ogg']]) {
  await publish(jid, { type, media: Buffer.from('mock bytes'), mimetype })
  const node = sent.at(-1)
  assert.equal(node.tag, 'status')
  assert.equal(node.attrs.media_id, 'media-handle')
  assert.equal(node.content[0].attrs.mediatype, type)
  assert.match(new URL(uploads.at(-1).url).pathname, new RegExp(`^/newsletter/newsletter-${type}/`))
  const media = proto.Message.decode(node.content[0].content)[`${type}Message`]
  assert.equal(media.directPath, '/example')
  assert.equal(media.contextInfo.statusAttributions[0].type, 9)
  if (type !== 'audio') assert.equal(media.thumbnailDirectPath, '/thumb')
}

await publish(jid, { type: 'video', media: Buffer.from('mock gif bytes'), mimetype: 'video/mp4', gifPlayback: true })
assert.equal(sent.at(-1).content[0].attrs.mediatype, 'gif')
assert.equal(proto.Message.decode(sent.at(-1).content[0].content).videoMessage.gifPlayback, true)

mediaHandle = undefined
await assert.rejects(publish(jid, { type: 'image', media: Buffer.from('mock bytes'), mimetype: 'image/jpeg' }), /identificador/)
assert.equal(sent.length, 5)
response = 'timeout'
await assert.rejects(publish(jid, { type: 'text', text: 'Teste' }), /sem confirmação/)
assert.equal(sent.length, 6)
response = 'reject'
await assert.rejects(publish(jid, { type: 'text', text: 'Teste' }), /403/)
assert.equal(sent.length, 7)
await assert.rejects(revoke(jid,'abc'))
response='ok'
assert.equal((await revoke(jid,'abc')).id,'abc')
assert.equal(sent.at(-1).tag,'status')
assert.equal(sent.at(-1).attrs.edit,'8')
