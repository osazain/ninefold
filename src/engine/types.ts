export type Champion={id:number;name:string;roleWeights:number[];macroProfile:number[];damageType:"AD"|"AP"|"MIXED";tags:string[];archetypeColor:string};
export type Team={id:string;name:string;macroVector:number[];sampleSize:number;playerWeights:number[][];scout:{tau:number;lambdaScout:number}};
export type Bundle={metadata:{source:string;schemaVersion:string;patchLabel:string;description:string};champions:Champion[];synergies:number[][];counters:number[][];teams:Team[];scenarios?:{id:string;name:string;blue:number[];red:number[];banned:number[];locked:number[];turn:number;blueTeam?:string;redTeam?:string;bestOf?:number;game?:number;score?:number[]}[]};
export type Side="blue"|"red"; export type Action={champion:number;kind:"PICK"|"BAN"};
export type DraftMasks={blue:bigint;red:bigint;banned:bigint;locked:bigint};
export type State={redFirst?:boolean;blue:number[];red:number[];banned:number[];locked:number[];turn:number;blueBans?:number[];redBans?:number[];masks?:DraftMasks};
