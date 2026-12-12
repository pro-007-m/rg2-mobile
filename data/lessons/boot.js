// Register the interactive edition before the library indexes its original IDs.
window.TwistForgeLessons = async catalog => {
  const [ui, response] = await Promise.all([import('./oll.mjs'), fetch('lessons/oll.json')]);
  if (!response.ok) throw new Error('Не удалось открыть список OLL');
  ui.indexLessons(catalog, await response.json());
  return ui;
};
