export const suggestions=commands=>commands
export async function addMember(client,to,phone,check){
  if(typeof to!=='string'||!/^\d{5,24}(-\d+)?@g\.us$/.test(to)||typeof phone!=='string'||!/^\d{7,15}$/.test(phone))return [400,'Informe um número com DDI em um grupo.']
  if(!await check(client,to,{forceRefresh:true}))return [403,'A conta conectada precisa ser administradora do grupo.']
  const [result]=await client.group.addParticipants(to,[phone+'@s.whatsapp.net'])
  if(result?.status==='ok')return [200,'Participante adicionado.']
  if(result?.code===409)return [409,'Esse contato já está no grupo.']
  return [422,'O WhatsApp não confirmou a adição. Confira as permissões e a privacidade do contato.']
}
