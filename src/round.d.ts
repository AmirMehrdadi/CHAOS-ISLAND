export const ROUND: Readonly<Record<"firstCrack"|"cape"|"opening"|"pressure"|"sudden"|"lastEvent"|"island"|"interval"|"warning"|"power"|"continuous"|"centerGone"|"timeout", number>>;
export const ROTOR: Readonly<{period:number;duration:number;finalDelay:number;finalDuration:number}>;
export function rotorActive(t:number):boolean;
export function nextRotorStart(t:number):number;
export function rotorWarning(t:number):boolean;
export function sweepOffset(t:number):number;
export function sweepAngle(t:number):number;
export const BAR:Readonly<{halfLength:number;halfWidth:number;guard:number}>;
