import {kit} from './kit.mjs';
import * as lesson from '../large/lesson.mjs';
export const grips=lesson.grips;
export const validatePersonal=(item,grip,input)=>lesson.validatePersonal(kit,item,grip,input);
export const lessonPage=(host,ctx,entry)=>lesson.lessonPage(kit,host,ctx,entry);
