// Tiger regions and fact cards. Game data only: no rules here.
// Every number has a source in docs/facts.md. Check it there before you change it.
//
// The trail walks through 9 regions, from the hot tropics to the snowy north.
// 6 regions have living tigers. 3 regions remember tigers that are gone (extinct).
// All tigers are ONE species, Panthera tigris. The regional names are the traditional
// subspecies; the 2017 IUCN review groups them into 2 subspecies (see SCIENCE below).

export const SCIENCE = [
  'All tigers are one species: Panthera tigris.',
  'For a long time, scientists named 9 kinds (subspecies): 6 living and 3 extinct.',
  'In 2017, the IUCN cat experts grouped them into just 2: mainland tigers and Sunda island tigers.',
  'A 2018 DNA study found 6 living groups. Scientists still discuss it. This game uses the 9 traditional names.',
];

// group: 'mainland' (Panthera tigris tigris) or 'sunda' (Panthera tigris sondaica), from the 2017 IUCN review.
// land: the terrain look. lost: true for an extinct tiger (shown as a stone statue).
export const REGIONS = [
  {
    id: 'bengal', tiger: 'Bengal tiger', place: 'Sundarbans mangroves, India and Bangladesh', group: 'mainland',
    climate: 'Hot and wet. Tides flood the forest twice a day.', land: 'mangrove',
    status: 'Endangered. More than 4,000 live in the wild, most of them in India.',
    facts: [
      'India has about 3,700 wild tigers, more than any other country (2022 count).',
      'Sundarbans tigers swim between islands in salty tidal rivers.',
      'The Bangladesh part of the Sundarbans had 125 tigers in its 2024 count.',
    ],
  },
  {
    id: 'indochinese', tiger: 'Indochinese tiger', place: 'Hill forests of Thailand and Myanmar', group: 'mainland',
    climate: 'Tropical monsoon. A long dry season, then heavy summer rain.', land: 'monsoon',
    status: 'Endangered. Only a few hundred are left.',
    facts: [
      'Most Indochinese tigers live in the Western Forest Complex of Thailand.',
      'They are thought to be gone from Cambodia, Laos and Vietnam.',
      'Hill tigers walk long distances: one tiger needs a very big home range.',
    ],
  },
  {
    id: 'malayan', tiger: 'Malayan tiger', place: 'Rainforests of Peninsular Malaysia', group: 'mainland',
    climate: 'Hot and rainy all year. No winter, no dry season.', land: 'rainforest',
    status: 'Critically Endangered. Fewer than 150 are left.',
    facts: [
      'The tiger is the national animal of Malaysia. It is on the national coat of arms.',
      'Snares set for other animals are the biggest danger to Malayan tigers.',
      'Rangers and volunteers walk the forest to find and remove snares.',
    ],
  },
  {
    id: 'sumatran', tiger: 'Sumatran tiger', place: 'Forests and peat swamps of Sumatra, Indonesia', group: 'sunda',
    climate: 'Hot and rainy all year, from lowland swamps to cool mountains.', land: 'jungle',
    status: 'Critically Endangered. Fewer than 600 are left.',
    facts: [
      'Sumatran tigers are the smallest tigers alive today.',
      'They are the last living Sunda island tigers.',
      'Their forests are cut down for farms, so protected parks are very important.',
    ],
  },
  {
    id: 'javan', tiger: 'Javan tiger', place: 'Rainforests of Java, Indonesia', group: 'sunda', lost: true,
    climate: 'Hot and rainy all year.', land: 'island',
    status: 'Extinct. The last ones were seen in the 1970s.',
    facts: [
      'Java is a crowded island. Its forests became farms and towns.',
      'The last known Javan tigers lived in Meru Betiri, a park in east Java.',
      'It was a Sunda island tiger, like the Sumatran tiger.',
    ],
  },
  {
    id: 'bali', tiger: 'Bali tiger', place: 'Forests of Bali, Indonesia', group: 'sunda', lost: true,
    climate: 'Hot, with a wet season and a dry season.', land: 'island',
    status: 'Extinct. The last one was seen in the 1930s or 1940s.',
    facts: [
      'The Bali tiger was the smallest tiger ever known.',
      'Bali is a small island, so it never had room for many tigers.',
      'Hunting and lost forest ended the Bali tiger.',
    ],
  },
  {
    id: 'southchina', tiger: 'South China tiger', place: 'Mountain forests of southern China', group: 'mainland',
    climate: 'Subtropical. Hot, wet summers and cool winters.', land: 'bamboo',
    status: 'Not seen in the wild for decades. It lives on in zoos.',
    facts: [
      'No wild South China tiger has been confirmed since the 1970s and 1980s.',
      'All living South China tigers are in zoos and breeding centres.',
      'Long ago it was hunted as a pest. Now China protects it by law.',
    ],
  },
  {
    id: 'caspian', tiger: 'Caspian tiger', place: 'River reed beds of Central Asia, Iran and Turkey', group: 'mainland', lost: true,
    climate: 'Dry. Very hot summers and cold winters. Tigers lived by the rivers.', land: 'reeds',
    status: 'Extinct. The last ones were seen in the 1970s.',
    facts: [
      'Caspian tigers lived in tall reed beds and river forests in dry country.',
      'DNA shows the Caspian tiger was very close to the Amur tiger.',
      'Kazakhstan has a plan to bring tigers back to the Ili river delta, using Amur tigers.',
    ],
  },
  {
    id: 'amur', tiger: 'Amur tiger', place: 'Snowy forests of the Russian Far East and north-east China', group: 'mainland',
    climate: 'Very cold. Winter can be colder than -30 °C, with deep snow.', land: 'snow',
    status: 'Endangered. About 750 live in Russia (2022 count), and some in China.',
    facts: [
      'Amur tigers grow long, thick winter fur and a layer of fat against the cold.',
      'In the 1940s, fewer than 50 Amur tigers were left. Protection brought them back.',
      'It is also called the Siberian tiger.',
    ],
  },
];

// General facts, for the start and the sanctuary at the end.
export const GENERAL = [
  'About 3,700 to 5,600 tigers live in the wild (IUCN, 2022). All tigers are Endangered.',
  'No two tigers have the same stripes. The stripes are on their skin too.',
  'Tigers are the biggest cats in the world, and they are good swimmers.',
  'Tigers have a white spot on the back of each ear.',
  'International Tiger Day is on 29 July.',
];
