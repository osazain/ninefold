export type Mask=bigint;
import {DraftMasks,State} from "./types";
export const emptyMask=():Mask=>0n;
function index(i:number){
  if(!Number.isInteger(i)||i<0||i>=128)throw new RangeError("Expected bit index 0..127");
  return BigInt(i);
}
export const hasBit=(m:Mask,i:number):boolean=>Number.isInteger(i)&&i>=0&&i<128&&(m&(1n<<BigInt(i)))!==0n;
export const withBit=(m:Mask,i:number):Mask=>m|(1n<<index(i));
export const withoutBit=(m:Mask,i:number):Mask=>m&~(1n<<index(i));
export const orMask=(a:Mask,b:Mask):Mask=>a|b;
export const andMask=(a:Mask,b:Mask):Mask=>a&b;
export const popcount=(m:Mask):number=>{if(m<0n)throw new RangeError("Negative mask");let n=0;while(m){m&=m-1n;n++;}return n;};
export function forEachBit(m:Mask,cb:(i:number)=>void){if(m<0n)throw new RangeError("Negative mask");let i=0;while(m){if(m&1n)cb(i);m>>=1n;i++;}}
export const maskFromIds=(ids:number[]):Mask=>ids.reduce((mask,id)=>withBit(mask,id),0n);
export const masksFromState=(state:State):DraftMasks=>state.masks??{
  blue:maskFromIds(state.blue),red:maskFromIds(state.red),banned:maskFromIds(state.banned),locked:maskFromIds(state.locked),
};
const mix64=(input:bigint)=>{let x=input&0xffffffffffffffffn;x=(x^(x>>30n))*0xbf58476d1ce4e5b9n&0xffffffffffffffffn;x=(x^(x>>27n))*0x94d049bb133111ebn&0xffffffffffffffffn;return (x^(x>>31n))&0xffffffffffffffffn;};
export function zobristState(masks:DraftMasks,turn:number,depth:number):bigint{
  let hash=mix64(BigInt(turn+1)*0x9e3779b97f4a7c15n)^mix64(BigInt(depth+1)*0xd1b54a32d192ed03n);
  const groups=[masks.blue,masks.red,masks.banned,masks.locked];
  groups.forEach((mask,side)=>forEachBit(mask,id=>{hash^=mix64(BigInt(id+1)*0x9e3779b97f4a7c15n+BigInt(side+1)*0x94d049bb133111ebn);}));
  return hash&0xffffffffffffffffn;
}
export const zobrist=(ids:number[],turn:number)=>zobristState({blue:maskFromIds(ids),red:0n,banned:0n,locked:0n},turn,0);
