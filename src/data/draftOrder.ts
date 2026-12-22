export const DRAFT_ORDER=["B_BAN","R_BAN","B_BAN","R_BAN","B_BAN","R_BAN","B_PICK","R_PICK","R_PICK","B_PICK","B_PICK","R_PICK","R_BAN","B_BAN","R_BAN","B_BAN","R_PICK","B_PICK","B_PICK","R_PICK"] as const;
const reversed=DRAFT_ORDER.map(step=>(step[0]==="B"?"R":"B")+step.slice(1)) as (typeof DRAFT_ORDER[number])[];
export const draftOrder=(redFirst=false)=>redFirst?reversed:DRAFT_ORDER;
