// Sample work can be handed over before the buyer nominates a production artwork file.
export function unfiledSampleLines(a){
  return [...(a.sampleLines?.values()||[])].filter(line=>!a.artworks.some(row=>row.key===line.key));
}
export function sampleBulkStatus(line,lang='zh'){
  const label={
    hold:['大货暂缓，不排印','The bulk production run remains on hold.'],
    cancelled:['大货已撤销','The bulk production run has been cancelled.'],
    released:['买家已单独放行大货，排印前核对适用图稿','The bulk run has a separate buyer release. The production file must still be checked.'],
    pending:['大货许可待核，不安排排印','Bulk printing is awaiting a separate release.']
  };
  return (label[line.bulkStatus]||label.pending)[lang==='en'?1:0];
}
