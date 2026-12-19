import {planFour} from './solver-engine.mjs';

self.onmessage=async({data})=>{
  try{
    self.postMessage({stages:await planFour(data.input,data)});
  }catch(error){
    self.postMessage({error:error.message||'Не удалось рассчитать этапы.'});
  }
};
