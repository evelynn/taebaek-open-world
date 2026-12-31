// A trip uses the existing album stamps, including those earned before this update.
const routes = [
  ['황지의 하루', ['station','market','pond','bridge']],
  ['도심 문화 산책', ['cath','cityhall','arts','tower']],
  ['철길과 마을', ['mungok','train','mural','fall']]
];

export function photoTrips(stamps) {
  return routes.map(([name,keys]) => {
    const remaining=keys.filter(key => !stamps[key]);
    return {name,keys,next:remaining[0],count:keys.length-remaining.length};
  });
}
