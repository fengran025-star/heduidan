
import {sourceParts} from './extract.js';
const objects={bag:/\b(?:bag|bags|pouch|pouches|sleeve)s?\b/i,insert:/\b(?:insert|inserts|divider|dividers|partition|partitions|tray|trays)\b/i,protection:/\b(?:buffer|padding|cushion(?:ing)?|protective (?:packing|wrap)|foam|protector)s?\b/i};
export function fitContext(mails){
  const states={};let empty=false,evidence='';
  for(const mail of mails){
    for(const part of sourceParts(mail.text)){
      for(const clause of part.quote.split(/\s+(?:but|whereas|however)\s+|[;]/i)){
        if(/\?|\b(?:might|if we|previously|last order)\b/i.test(clause))continue;
        if(/\b(?:empty (?:display |retail )?(?:carton|box)|(?:carton|box) (?:will be |is |remains )?empty|no contents)\b/i.test(clause)){empty=true;evidence=part.quote;}
        const without=clause.search(/\b(?:no|without|exclude|omitting|omit|remove|does not include|don't include|not using)\b/i);
        for(const [key,pattern] of Object.entries(objects)){
          const i=clause.search(pattern);if(i<0)continue;
          states[key]=without>=0&&without<i?'out':'in';evidence=part.quote;
          if(states[key]==='in')empty=false;
        }
      }
    }
  }
  const included=Object.keys(states).filter(k=>states[k]==='in');
  return {included,excluded:empty||(!included.length&&Object.values(states).filter(s=>s==='out').length>=2),evidence};
}
