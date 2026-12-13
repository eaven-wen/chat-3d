// Uncompressed ZIP with UTF-8 filenames. Both files originate from one snapshot.
const utf8=new TextEncoder();
const table=Uint32Array.from({length:256},(_,value)=>{
  for(let bit=0;bit<8;bit++)value=(value>>>1)^((value&1)?0xedb88320:0);
  return value>>>0;
});
function crc32(bytes){
  let crc=0xffffffff;
  for(const byte of bytes)crc=(crc>>>8)^table[(crc^byte)&255];
  return (crc^0xffffffff)>>>0;
}
function header(size,signature){
  const bytes=new Uint8Array(size),view=new DataView(bytes.buffer);
  const word=(offset,value)=>view.setUint16(offset,value,true);
  const long=(offset,value)=>view.setUint32(offset,value,true);
  long(0,signature);
  return {bytes,word,long};
}
export async function exportPair(file){
  const obj=utf8.encode(file.obj);
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',obj));
  const sha256=Array.from(hash,v=>v.toString(16).padStart(2,'0')).join('');
  const metadata={...file.measurement,objFile:file.name,sha256};
  const records=[[file.name,obj],['测量.json',utf8.encode(JSON.stringify(metadata,null,2))]];
  const parts=[],directory=[];
  let offset=0,directorySize=0;
  for(const [path,data] of records){
    const name=utf8.encode(path),crc=crc32(data);
    const local=header(30,0x04034b50),central=header(46,0x02014b50);
    local.word(4,20);local.word(6,0x800);local.word(12,33);
    local.long(14,crc);local.long(18,data.length);local.long(22,data.length);local.word(26,name.length);
    central.word(4,20);central.word(6,20);central.word(8,0x800);central.word(14,33);
    central.long(16,crc);central.long(20,data.length);central.long(24,data.length);
    central.word(28,name.length);central.long(42,offset);
    parts.push(local.bytes,name,data);directory.push(central.bytes,name);
    offset+=30+name.length+data.length;directorySize+=46+name.length;
  }
  const end=header(22,0x06054b50);
  end.word(8,records.length);end.word(10,records.length);end.long(12,directorySize);end.long(16,offset);
  return new Blob([...parts,...directory,end.bytes],{type:'application/zip'});
}
