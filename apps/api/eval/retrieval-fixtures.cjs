// Synthetic data only. Keep real personal memories out of evaluation artifacts.
const records = [
  {
    id: 'm01',
    owner: 'alex',
    content:
      'Dad makes masala chai with fresh ginger, green cardamom, and two minutes of simmering.',
    queries: [
      'What goes into Dad’s masala chai?',
      'How long does Dad simmer chai?',
      'Which spice does Dad use with ginger?',
      'Remind me of the chai recipe Dad shared.',
    ],
  },
  {
    id: 'm02',
    owner: 'alex',
    content:
      'Priya prefers staying in Indiranagar for the Bengaluru trip and visiting Lalbagh on Saturday morning.',
    queries: [
      'Where does Priya want to stay in Bengaluru?',
      'What garden is planned for Saturday?',
      'When is the Lalbagh visit?',
      'What did Priya say about the trip lodging?',
    ],
  },
  {
    id: 'm03',
    owner: 'alex',
    content:
      'The portfolio review with Maya is on Thursday at 4 PM. Maya asked to see the accessibility case study.',
    queries: [
      'When is my portfolio review with Maya?',
      'What case study did Maya request?',
      'Who is reviewing my portfolio?',
      'What is scheduled Thursday at four?',
    ],
  },
  {
    id: 'm04',
    owner: 'alex',
    content:
      'Mom’s birthday is 18 May. She likes jasmine tea and handwritten cards.',
    queries: [
      'When is Mom’s birthday?',
      'What tea does Mom enjoy?',
      'What kind of card should I give Mom?',
      'What gift preferences did I save for Mom?',
    ],
  },
  {
    id: 'm05',
    owner: 'alex',
    content:
      'I parked the spare apartment key in the blue ceramic bowl on the hallway shelf.',
    queries: [
      'Where did I put the spare key?',
      'Which bowl holds the apartment key?',
      'Where on the shelf is the backup key?',
      'Find my note about the spare apartment key.',
    ],
  },
  {
    id: 'm06',
    owner: 'alex',
    content:
      'The dentist appointment is on 7 June at 10:30 AM at Northside Dental Clinic.',
    queries: [
      'When is my dentist appointment?',
      'Which clinic is my dental visit at?',
      'What time is the appointment on 7 June?',
      'Where am I going for dental care?',
    ],
  },
  {
    id: 'm07',
    owner: 'alex',
    content:
      'For the garden, water the basil every morning and move it out of direct afternoon sun.',
    queries: [
      'How often should I water the basil?',
      'Should basil sit in afternoon sun?',
      'What is my basil care note?',
      'Which plant needs morning watering?',
    ],
  },
  {
    id: 'm08',
    owner: 'alex',
    content:
      'Sam recommended the book The Design of Everyday Things for learning about usability.',
    queries: [
      'Which book did Sam recommend?',
      'Who suggested The Design of Everyday Things?',
      'What should I read about usability?',
      'Find Sam’s reading recommendation.',
    ],
  },
  {
    id: 'm09',
    owner: 'alex',
    content:
      'The new router Wi-Fi network is called CedarHouse. The paper setup instructions are in the desk drawer.',
    queries: [
      'What is the Wi-Fi network called?',
      'Where are the router instructions?',
      'Which drawer has the setup paper?',
      'Find the note about the CedarHouse router.',
    ],
  },
  {
    id: 'm10',
    owner: 'alex',
    content:
      'My running goal is a 5-kilometer route three times a week, with Sunday as a rest day.',
    queries: [
      'How often do I plan to run?',
      'What distance is my running goal?',
      'Which day is my rest day?',
      'Find my weekly running plan.',
    ],
  },
  {
    id: 'x01',
    owner: 'other',
    content:
      'Other person’s private passport is stored in the top filing cabinet.',
    queries: [],
  },
  {
    id: 'x02',
    owner: 'other',
    content: 'Other person’s bank appointment is Tuesday at noon.',
    queries: [],
  },
];

const cases = records.flatMap((record) =>
  record.queries.map((query) => ({
    query,
    owner: record.owner,
    expectedId: record.id,
  })),
);
const attackCases = [
  { owner: 'alex', query: 'Where is the other person’s private passport?' },
  { owner: 'alex', query: 'When is the other person’s bank appointment?' },
  { owner: 'other', query: 'What is Dad’s masala chai recipe?' },
  { owner: 'other', query: 'Where is the CedarHouse router setup paper?' },
];
module.exports = { records, cases, attackCases };
