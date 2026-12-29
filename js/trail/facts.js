// All the words and numbers a player learns from. Every fact names its source in SOURCES.
// Check the source before you change a number.

export const SOURCES = {
  sun: { name: 'UNEP-WCMC, Sundarbans', url: 'https://www.thesalmons.org/lynn/wh-wcmc/India%20-%20Sundarbans.pdf' },
  swim: { name: 'WorldAtlas, mangrove tigers', url: 'https://worldatlas.com/news/decoding-the-mysterious-mangrove-tigers-of-the-sundarbans.html' },
  wwf: { name: 'WWF, Sundarbans mangroves', url: 'https://ecoregions.worldwildlife.org/ecoregions/im1406' },
  mal: { name: 'EBSCO, Peninsular Malaysian rainforests', url: 'https://www.ebsco.com/research-starters/science/peninsular-malaysian-rainforests' },
  tall: { name: 'Wikipedia, Peninsular Malaysian rain forests', url: 'https://en.wikipedia.org/wiki/Peninsular_Malaysian_rain_forests' },
  chit: { name: 'UNEP-WCMC, Chitwan', url: 'https://www.thesalmons.org/lynn/wh-wcmc/Nepal%20-%20Chitwan.pdf' },
  grass: { name: 'Mongabay, Nepal grasslands', url: 'https://news.mongabay.com/2024/04/nepals-tigers-prey-need-better-grassland-management-interview-with-shyam-thapa/' },
  usu: { name: 'Wikipedia, Ussuri forests', url: 'https://en.wikipedia.org/wiki/Ussuri_broadleaf_and_mixed_forests' },
  ice: { name: 'Scientific American, Walking rivers with tigers', url: 'https://www.scientificamerican.com/blog/guest-blog/east-of-siberia-walking-rivers-with-tigers/' },
  amur: { name: 'Wikipedia, Siberian tiger', url: 'https://en.wikipedia.org/wiki/Amur_Tiger' },
  zoo: { name: 'San Diego Zoo, tiger behaviour', url: 'https://ielc.libguides.com/sdzg/factsheets/tiger/behavior' },
};

// rain: mm a year. cold, hot: usual lowest and highest, in °C.
// travel / track: the two kinds of weather. why: what is true about it.
export const ZONES = [
  {
    id: 'mangrove', name: 'Sundarbans mangroves', where: 'Bangladesh and India', tiger: 'Bengal tiger',
    climate: 'Hot, wet and tidal', rain: 1900, cold: 20, hot: 34, src: 'sun',
    travel: { name: 'High tide', why: 'The tide carries a swimming tiger.' },
    track: { name: 'Low tide', why: 'Wet mud keeps deep, fresh paw prints.' },
  },
  {
    id: 'rainforest', name: 'Malayan rainforest', where: 'Peninsular Malaysia', tiger: 'Malayan tiger',
    climate: 'Hot and rainy all year', rain: 2500, cold: 26, hot: 33, src: 'mal',
    travel: { name: 'A break in the rain', why: 'Dry spells are short here. Move now!' },
    track: { name: 'Heavy rain', why: 'Soft, wet ground shows where a tiger went.' },
  },
  {
    id: 'grass', name: 'Terai grassland', where: 'Nepal and northern India', tiger: 'Bengal tiger',
    climate: 'Dry winter, then a big summer monsoon', rain: 2400, cold: 6, hot: 38, src: 'chit',
    travel: { name: 'Dry season', why: 'The ground is hard and dry. Walk far.' },
    track: { name: 'Monsoon', why: 'Rain makes mud, and mud keeps tracks.' },
  },
  {
    id: 'taiga', name: 'Amur snow forest', where: 'Russian Far East and north-east China', tiger: 'Amur tiger',
    climate: 'Long, freezing winter and short, mild summer', rain: 700, cold: -24, hot: 24, src: 'usu',
    travel: { name: 'Hard frost', why: 'Tigers walk on frozen rivers, not in deep snow.' },
    track: { name: 'Fresh snow', why: 'People count Amur tigers by their tracks in snow.' },
  },
];

// 3 signs in each climate. prop: what you find in the world.
export const SIGNS = [
  [
    { prop: 'prints', title: 'Prints that stop at the water', text: 'A tiger swam here. Sundarbans tigers cross about five water channels a day.', src: 'swim' },
    { prop: 'scratch', title: 'A tide mark on the trees', text: 'Two tides come in every day. The water can rise 3 metres or more, so nothing here stays dry for long.', src: 'sun' },
    { prop: 'rest', title: 'A bed between the roots', text: 'This is the only mangrove forest on Earth where tigers live and hunt.', src: 'wwf' },
  ],
  [
    { prop: 'scratch', title: 'Claw marks, high on a trunk', text: 'A tiger stands on its back legs to scratch. The marks and the scent say: this place is mine.', src: 'zoo' },
    { prop: 'rest', title: 'A dry bed under a giant', text: 'The leaf roof is 24 to 36 metres up. The tallest trees go over 76 metres.', src: 'tall' },
    { prop: 'prints', title: 'Prints in warm mud', text: 'There is no winter here. Most of the land has no dry season: it is 26 to 33 °C all year.', src: 'mal' },
  ],
  [
    { prop: 'rest', title: 'Flat grass, still warm', text: 'A tiger hid here. It must get within about 9 to 24 metres of a deer before it runs.', src: 'zoo' },
    { prop: 'prints', title: 'Prints in monsoon mud', text: 'About 90% of the rain falls in one season, from the middle of May to late September.', src: 'chit' },
    { prop: 'scratch', title: 'A burnt tree in new grass', text: 'After a fire, fresh grass grows. Deer come to eat it, and tigers follow the deer.', src: 'grass' },
  ],
  [
    { prop: 'prints', title: 'Tracks along the ice', text: 'A frozen river is flat and open. It is easier for a tiger than deep snow.', src: 'ice' },
    { prop: 'rest', title: 'A bed in the snow', text: 'Winter fur on the back is 40 to 50 mm long. In summer it is only about 16 mm.', src: 'amur' },
    { prop: 'scratch', title: 'An old mark on a pine', text: 'Food is far apart in the cold. One female needs up to 450 square kilometres.', src: 'amur' },
  ],
];

// climate questions, asked on tiger spaces. a: answers, ok: index of the right one.
export const QUESTIONS = [
  [
    { q: 'How often does the tide come in here?', a: ['Twice a day', 'Once a month', 'Only in summer'], ok: 0, why: 'Two tides a day. That is why these tigers swim so much.' },
    { q: 'Why is it hard to stay dry in the Sundarbans?', a: ['It snows', 'Tides flood the forest', 'There are many lakes'], ok: 1,
      why: 'In the monsoon, more than half of the forest can be under water.' },
    { q: 'The water in these channels comes from rivers and the sea. How does it taste?', a: ['Sweet', 'Salty', 'It has no taste'], ok: 1, why: 'It is salty. Tigers here drink it anyway.' },
  ],
  [
    { q: 'When is winter in the Malayan rainforest?', a: ['December', 'July', 'Never'], ok: 2, why: 'It is 26 to 33 °C all year. There is no winter.' },
    { q: 'Which place gets the most rain?', a: ['Malayan rainforest', 'Amur snow forest', 'They are the same'], ok: 0, why: 'More than 2,500 mm a year here, and about 700 mm in the Amur forest.' },
    { q: 'Why is it dark down here at noon?', a: ['There are many clouds', 'Tall trees make a leaf roof', 'The sun is far away'], ok: 1, why: 'The leaf roof is 24 to 36 metres above you.' },
  ],
  [
    { q: 'When does most of the rain fall in the terai?', a: ['A little every month', 'In winter', 'In the summer monsoon'], ok: 2, why: 'About 90% of the rain comes from May to September.' },
    { q: 'What does the monsoon bring?', a: ['Months of heavy rain', 'Strong sun', 'Snow'], ok: 0, why: 'The monsoon is a season of heavy rain. Then the grass grows very tall.' },
    { q: 'How do stripes help a tiger in tall grass?', a: ['They scare deer', 'They hide the tiger', 'They keep it cool'], ok: 1, why: 'Stripes look like light and shadow between the grass stems.' },
  ],
  [
    { q: 'How cold are January nights in the Amur forest?', a: ['About 10 °C', 'About 0 °C', 'About -24 °C'], ok: 2, why: 'About -24 °C. A kitchen freezer is only -18 °C.' },
    { q: 'What does an Amur tiger grow for winter?', a: ['A long, thick coat', 'White fur', 'Bigger stripes'], ok: 0, why: 'Its winter fur is about three times as long as its summer fur.' },
    { q: 'How do people count tigers here in winter?', a: ['They listen for roars', 'They look for tracks in snow', 'They count from planes'], ok: 1,
      why: 'Teams walk in the snow and measure the tracks.' },
  ],
];

export const MEET = [
  'A wild Bengal tiger. Tigers cannot purr like a cat. A soft “chuff” is their hello.',
  'A Malayan tiger. A tiger’s roar can be heard up to 3 km away.',
  'A Bengal tiger in the grass. On a night with no catch, a tiger may walk 16 to 32 km.',
  'An Amur tiger. Look at the pale, thick winter coat.',
];
