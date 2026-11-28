// Outlook can start its history with a second From/Sent header, with or without a divider.
export function forwardedSections(text){
 const result=[];
 for(const m of text.matchAll(/^(?:[ \t]*(?:-{2,}[ \t]*(?:original|forwarded) message[^\r\n]*|begin forwarded message:?)|[ \t]*From:[^\r\n]*\r?\n[ \t]*(?:Sent|Date):[^\r\n]*)[ \t]*$/gim)){
   if(/^[ \t]*from:/i.test(m[0])&&!text.slice(0,m.index).replace(/^[ \t]*(?:from|to|cc|bcc|subject|sent|date|reply-to|message-id):[^\r\n]*/gim,'').trim())continue;
   result.push(m.index);
 }
 return result;
}
