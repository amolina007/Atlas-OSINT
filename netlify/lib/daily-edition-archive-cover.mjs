import catalog from './daily-edition-cover-catalog.json' with {type:'json'};

export function historicalCover(edition){
  const key=edition.date+'/'+edition.slot;
  const cover=Object.hasOwn(catalog,key)?catalog[key]:null;
  if(!cover||cover.title!==edition.stories?.[0]?.title)return null;
  return {editorial:true,asset:cover.asset,alt:cover.alt};
}
