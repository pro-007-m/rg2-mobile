import * as art from '../large/art.mjs';
export const colors=art.colors;
export const start=setup=>art.start(4,setup);
export const masked=(state,mask)=>art.masked(4,state,mask);
export const cubeArt=(state,mask,label)=>art.cubeArt(4,state,mask,label);
