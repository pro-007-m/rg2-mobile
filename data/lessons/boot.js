// Register the interactive edition before the library indexes its original IDs.
window.TwistForgeLessons = async catalog => {
  const load=async file=>{
    const response=await fetch('lessons/'+file+'.json');
    if(!response.ok)throw Error('Не удалось открыть уроки '+file.toUpperCase());
    return response.json();
  };
  const [ui, oll, pairs, pll, coll] = await Promise.all([import('./oll.mjs'), load('oll'), load('f2l'), load('pll'), load('coll')]);
  ui.indexWorkshop(catalog);
  ui.indexLessons(catalog, oll);
  ui.indexPairs(catalog, pairs);
  ui.indexPLL(catalog, pll);
  ui.indexCOLL(catalog, coll);
  return ui;
};
