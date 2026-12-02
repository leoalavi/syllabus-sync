/**
 * Synthetic academic dataset for the private University review environment.
 *
 * Everything here is invented: people, units, assessments, timetables, events
 * and notifications. Unit codes use subject prefixes that do not exist in the
 * University's unit list (tests/review/review-dataset.test.ts checks this
 * against data/mqUnitsData.ts), and no text comes from the Course Handbook or
 * Unit Guides.
 *
 * Dates are generated relative to the week the seed runs, so the calendar is
 * populated whenever reviewers look at it. A weekly class timetable covers the
 * whole period; assessments run from two weeks ago to about nine weeks ahead.
 *
 * Building codes are the app's own campus-support building identifiers (used
 * only so "Show location" works); no University map content is involved.
 */

export const REVIEW_EMAIL_DOMAIN = 'review.syllabus-sync.app';

/** Fixed UUIDs for the synthetic public events, so re-seeding updates in place. */
const eventId = (n) => `e0e0e0e0-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const REVIEW_PUBLIC_EVENT_IDS = Array.from({ length: 12 }, (_, i) => eventId(i + 1));

export const REVIEW_PERSONAS = [
  {
    key: 'reviewer1',
    email: `reviewer1@${REVIEW_EMAIL_DOMAIN}`,
    fullName: 'Alex Morgan',
    course: 'Bachelor of Information Technology',
    year: '2',
    faculty: 'Faculty of Science and Engineering',
    theme: 'light',
    gamification: { xp: 860, streak: 6, longest: 14 },
    units: [
      {
        code: 'CODE2140',
        name: 'Web Systems Studio',
        color: '#2563EB',
        description: 'Fictional unit: building and testing small web applications in teams.',
        building: '4ER',
        room: '210',
        classes: [
          ['Monday', '09:00', '11:00'],
          ['Wednesday', '14:00', '15:00'],
        ],
      },
      {
        code: 'DATS2100',
        name: 'Data Storytelling',
        color: '#059669',
        description: 'Fictional unit: turning datasets into clear charts and short reports.',
        building: '9WW',
        room: '120',
        classes: [
          ['Tuesday', '10:00', '12:00'],
          ['Thursday', '15:00', '16:00'],
        ],
      },
      {
        code: 'DSGN2210',
        name: 'Interaction Design Methods',
        color: '#7C3AED',
        description: 'Fictional unit: user research, prototyping and usability testing.',
        building: '12WW',
        room: '105',
        classes: [['Wednesday', '10:00', '12:00']],
      },
      {
        code: 'CRIT1050',
        name: 'Critical Thinking for the Digital Age',
        color: '#D97706',
        description: 'Fictional unit: evaluating sources, arguments and evidence online.',
        building: '6WW',
        room: 'G02',
        classes: [
          ['Thursday', '10:00', '11:00'],
          ['Friday', '13:00', '15:00'],
        ],
      },
    ],
    deadlines: [
      ['CODE2140', 'Sprint 1 demo', 'Presentation', 'High', -9, true],
      ['DATS2100', 'Weekly quiz 3', 'Quiz', 'Low', -4, true],
      ['CRIT1050', 'Source evaluation journal', 'Assignment', 'Medium', 2, false],
      ['DSGN2210', 'Usability test plan', 'Assignment', 'High', 5, false],
      ['DATS2100', 'Weekly quiz 4', 'Quiz', 'Low', 3, false],
      ['CODE2140', 'Sprint 2 code review', 'Assignment', 'Urgent', 9, false],
      ['DATS2100', 'Data story draft', 'Assignment', 'Medium', 16, false],
      ['DSGN2210', 'Prototype presentation', 'Presentation', 'High', 23, false],
      ['CRIT1050', 'Argument mapping essay', 'Assignment', 'High', 30, false],
      ['CODE2140', 'Final team project', 'Assignment', 'Urgent', 44, false],
      ['DATS2100', 'Final examination', 'Exam', 'High', 55, false],
      ['CRIT1050', 'Final examination', 'Exam', 'High', 58, false],
    ],
    todos: [
      ['Book a group room for the sprint retro', 'Medium', 1, false],
      ['Re-run usability test with two more participants', 'High', 4, false],
      ['Read chapter 5 of the data visualisation reader', 'Low', 6, false],
      ['Email tutor about the journal format', 'Low', -2, true],
      ['Set up the team repository', 'High', -8, true],
    ],
    events: [
      [
        'Study group: Data Storytelling',
        'Weekly study group to compare chart drafts.',
        'Library study room',
        'LIB',
        'Academic',
        1,
        '16:00',
        '17:30',
      ],
      [
        'Coding club meet-up',
        'Fictional student club evening.',
        'Campus hub',
        '18WW',
        'Social',
        3,
        '18:00',
        '20:00',
      ],
      [
        'Mock interview practice',
        'Peer practice session for internship interviews.',
        'Careers space',
        '16UA',
        'Career',
        8,
        '11:00',
        '12:00',
      ],
    ],
  },
  {
    key: 'reviewer2',
    email: `reviewer2@${REVIEW_EMAIL_DOMAIN}`,
    fullName: 'Priya Nair',
    course: 'Bachelor of Commerce',
    year: '1',
    faculty: 'Macquarie Business School',
    theme: 'system',
    gamification: { xp: 340, streak: 3, longest: 5 },
    units: [
      {
        code: 'LEAD1010',
        name: 'Foundations of Leadership',
        color: '#DB2777',
        description: 'Fictional unit: leadership styles, teams and ethical decision-making.',
        building: '4ER',
        room: '105',
        classes: [
          ['Monday', '12:00', '14:00'],
          ['Thursday', '09:00', '10:00'],
        ],
      },
      {
        code: 'PLAN1200',
        name: 'Personal Finance Planning',
        color: '#0891B2',
        description: 'Fictional unit: budgeting, saving and reading simple financial statements.',
        building: '12SW',
        room: '220',
        classes: [['Tuesday', '14:00', '16:00']],
      },
      {
        code: 'DATS1010',
        name: 'Spreadsheets and Business Data',
        color: '#16A34A',
        description: 'Fictional unit: formulas, pivot tables and clean data for business.',
        building: '9WW',
        room: '201',
        classes: [
          ['Wednesday', '09:00', '11:00'],
          ['Friday', '10:00', '11:00'],
        ],
      },
      {
        code: 'STDY1001',
        name: 'Academic Skills Studio',
        color: '#EA580C',
        description: 'Fictional unit: note-taking, referencing and time management.',
        building: 'LIB',
        room: '301',
        classes: [['Thursday', '13:00', '15:00']],
      },
    ],
    deadlines: [
      ['STDY1001', 'Referencing practice', 'Quiz', 'Low', -6, true],
      ['DATS1010', 'Pivot table exercise', 'Assignment', 'Medium', 1, false],
      ['LEAD1010', 'Reflective blog post 1', 'Assignment', 'Medium', 4, false],
      ['PLAN1200', 'Budget case study', 'Assignment', 'High', 11, false],
      ['STDY1001', 'Study plan submission', 'Assignment', 'Low', 13, false],
      ['LEAD1010', 'Team leadership presentation', 'Presentation', 'High', 25, false],
      ['DATS1010', 'Mid-session test', 'Quiz', 'High', 19, false],
      ['PLAN1200', 'Final examination', 'Exam', 'High', 52, false],
      ['DATS1010', 'Final examination', 'Exam', 'High', 57, false],
    ],
    todos: [
      ['Download the budget case study template', 'Medium', 0, false],
      ['Practise pivot tables with the sample sheet', 'High', 1, false],
      ['Join the peer mentoring session', 'Low', 5, false],
      ['Collect receipts for the budgeting exercise', 'Low', -3, true],
    ],
    events: [
      [
        'Peer mentoring drop-in',
        'Fictional first-year mentoring session.',
        'Student lounge',
        '18WW',
        'Academic',
        2,
        '12:00',
        '13:00',
      ],
      [
        'Business society trivia night',
        'Fictional student society social.',
        'Campus bar',
        'UBAR',
        'Social',
        6,
        '18:30',
        '21:00',
      ],
    ],
  },
  {
    key: 'reviewer3',
    email: `reviewer3@${REVIEW_EMAIL_DOMAIN}`,
    fullName: 'Sam Okafor',
    course: 'Bachelor of Arts',
    year: '3',
    faculty: 'Faculty of Arts',
    theme: 'dark',
    gamification: { xp: 1520, streak: 12, longest: 21 },
    units: [
      {
        code: 'INQR3100',
        name: 'Research Inquiry Project',
        color: '#4F46E5',
        description: 'Fictional unit: an independent research project with a supervisor.',
        building: '25BWW',
        room: '330',
        classes: [['Tuesday', '11:00', '13:00']],
      },
      {
        code: 'CRTV3020',
        name: 'Creative Writing Workshop',
        color: '#BE123C',
        description: 'Fictional unit: drafting, workshopping and revising short fiction.',
        building: '25BWW',
        room: '110',
        classes: [['Wednesday', '15:00', '18:00']],
      },
      {
        code: 'FUTR3010',
        name: 'Futures and Society',
        color: '#0D9488',
        description: 'Fictional unit: scenarios, foresight methods and social change.',
        building: '4ER',
        room: '312',
        classes: [
          ['Monday', '10:00', '12:00'],
          ['Thursday', '11:00', '12:00'],
        ],
      },
      {
        code: 'WELL2005',
        name: 'Wellbeing and Performance',
        color: '#65A30D',
        description: 'Fictional unit: sleep, stress and habits that support study.',
        building: 'SPORT',
        room: 'Studio 2',
        classes: [['Friday', '09:00', '11:00']],
      },
    ],
    deadlines: [
      ['INQR3100', 'Literature review', 'Assignment', 'High', -12, true],
      ['CRTV3020', 'Workshop story draft', 'Assignment', 'Medium', -2, true],
      ['FUTR3010', 'Scenario poster', 'Presentation', 'Medium', 3, false],
      ['WELL2005', 'Habit tracker reflection', 'Assignment', 'Low', 6, false],
      ['INQR3100', 'Methods chapter', 'Assignment', 'Urgent', 10, false],
      ['CRTV3020', 'Revised story portfolio', 'Assignment', 'High', 27, false],
      ['INQR3100', 'Research presentation', 'Presentation', 'High', 37, false],
      ['FUTR3010', 'Final examination', 'Exam', 'High', 54, false],
    ],
    todos: [
      ['Meet supervisor about the methods chapter', 'High', 2, false],
      ['Swap drafts with the writing group', 'Medium', 4, false],
      ['Print the scenario poster', 'Low', 2, false],
      ['Submit ethics checklist', 'High', -10, true],
    ],
    events: [
      [
        'Writing group',
        'Fictional weekly writing circle.',
        'Library level 2',
        'LIB',
        'Academic',
        2,
        '16:00',
        '17:00',
      ],
      [
        'Postgraduate study info session',
        'Fictional information evening.',
        'Lecture theatre',
        'MQTH',
        'Career',
        9,
        '17:30',
        '19:00',
      ],
    ],
  },
];

/**
 * Twelve campus-wide events, all fictional, spread over the next six weeks.
 * [title, description, location, building, category, dayOffset, start, end, featured]
 */
export const REVIEW_PUBLIC_EVENTS = [
  [
    'Welcome back barbecue',
    'Free sausage sizzle and lawn games (fictional event).',
    'Central courtyard',
    '18WW',
    'Free Food',
    1,
    '12:00',
    '14:00',
    true,
  ],
  [
    'Study skills masterclass',
    'Planning a busy week, with worked examples (fictional event).',
    'Library level 3',
    'LIB',
    'Academic',
    2,
    '10:00',
    '11:30',
    false,
  ],
  [
    'Careers speed networking',
    'Meet fictional employers in five-minute rounds.',
    'Careers space',
    '16UA',
    'Career',
    4,
    '15:00',
    '17:00',
    true,
  ],
  [
    'Board games afternoon',
    'Drop-in games and snacks (fictional event).',
    'Student lounge',
    '18WW',
    'Social',
    5,
    '14:00',
    '17:00',
    false,
  ],
  [
    'Pancake breakfast',
    'Free pancakes before morning classes (fictional event).',
    'Campus hub',
    '18WW',
    'Free Food',
    8,
    '08:00',
    '10:00',
    false,
  ],
  [
    'Writing your first literature review',
    'Workshop with practice exercises (fictional event).',
    'Library study room',
    'LIB',
    'Academic',
    9,
    '13:00',
    '14:30',
    false,
  ],
  [
    'Resume clinic',
    'Bring a draft resume for feedback (fictional event).',
    'Careers space',
    '16UA',
    'Career',
    11,
    '11:00',
    '13:00',
    false,
  ],
  [
    'Outdoor movie night',
    'A fictional open-air screening on the lawn.',
    'Village green',
    'FIELDS',
    'Social',
    13,
    '19:00',
    '21:30',
    true,
  ],
  [
    'Exam preparation workshop',
    'Revision planning and practice questions (fictional event).',
    'Lecture theatre',
    'MQTH',
    'Academic',
    22,
    '10:00',
    '12:00',
    false,
  ],
  [
    'Free fruit Friday',
    'Fresh fruit stand (fictional event).',
    'Library entrance',
    'LIB',
    'Free Food',
    26,
    '09:00',
    '11:00',
    false,
  ],
  [
    'Internship panel',
    'Fictional students share internship experiences.',
    'Lecture theatre',
    'MQTH',
    'Career',
    30,
    '16:00',
    '17:30',
    false,
  ],
  [
    'End-of-session picnic',
    'Celebrate the end of classes (fictional event).',
    'Village green',
    'FIELDS',
    'Social',
    40,
    '12:00',
    '15:00',
    false,
  ],
];

// ---------------------------------------------------------------------------
// Date helpers (Sydney time, so classes and deadlines land at sensible hours)
// ---------------------------------------------------------------------------

const SYDNEY = 'Australia/Sydney';

function sydneyOffsetMinutes(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: SYDNEY,
    timeZoneName: 'longOffset',
  }).formatToParts(date);
  const name = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'GMT+10:00';
  const m = name.match(/GMT([+-])(\d{2}):(\d{2})/);
  if (!m) return 600;
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}

function sydneyDateParts(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SYDNEY,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  const [y, mo, d] = parts.split('-').map(Number);
  return { y, mo, d };
}

/** ISO timestamp for `HH:MM` Sydney time, `dayOffset` days from `base`'s Sydney date. */
export function sydneyAt(base, dayOffset, hhmm) {
  const { y, mo, d } = sydneyDateParts(base);
  const [h, mi] = hhmm.split(':').map(Number);
  const guess = new Date(Date.UTC(y, mo - 1, d + dayOffset, h, mi));
  const offset = sydneyOffsetMinutes(guess);
  return new Date(guess.getTime() - offset * 60_000).toISOString();
}

/** All rows for one persona, given the reviewer's auth user id. */
export function buildPersonaRows(persona, userId, now = new Date()) {
  const units = persona.units.map((u) => ({
    user_id: userId,
    code: u.code,
    name: u.name,
    color: u.color,
    description: u.description,
    building: u.building,
    room: u.room,
    location: { building: u.building, room: u.room },
    notification_enabled: true,
  }));

  const deadlines = persona.deadlines.map(([code, title, type, priority, days, completed]) => {
    const unit = persona.units.find((u) => u.code === code);
    const isExam = type === 'Exam';
    return {
      user_id: userId,
      unit_code: code,
      title,
      description: `Synthetic ${type.toLowerCase()} for ${code} ${unit.name}.`,
      type,
      priority,
      due_date: sydneyAt(now, days, isExam ? '09:00' : '23:59'),
      completed,
      color: unit.color,
      building: isExam ? unit.building : null,
      room: isExam ? unit.room : null,
      notification_enabled: !completed,
    };
  });

  const todos = persona.todos.map(([title, priority, days, completed]) => ({
    user_id: userId,
    title,
    priority,
    due_date: sydneyAt(now, days, '17:00'),
    completed,
    completed_at: completed ? sydneyAt(now, days, '16:00') : null,
    notification_enabled: !completed,
  }));

  const events = persona.events.map(
    ([title, description, location, building, category, days, start, end]) => ({
      user_id: userId,
      title,
      description,
      location,
      building,
      category,
      start_at: sydneyAt(now, days, start),
      end_at: sydneyAt(now, days, end),
      all_day: false,
      notification_enabled: true,
    }),
  );

  const upcoming = deadlines
    .filter((d) => !d.completed)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
  const notifications = [
    {
      user_id: userId,
      title: 'Welcome to the review environment',
      message: 'This account and everything in it is synthetic. Explore freely.',
      type: 'system',
      read: false,
    },
    ...upcoming.slice(0, 2).map((d) => ({
      user_id: userId,
      title: `Due soon: ${d.title}`,
      message: `${d.unit_code} ${d.type.toLowerCase()} is due soon.`,
      type: 'deadline',
      read: false,
    })),
  ];

  return { units, deadlines, todos, events, notifications };
}

export function buildPublicEvents(now = new Date()) {
  return REVIEW_PUBLIC_EVENTS.map(
    ([title, description, location, building, category, days, start, end, featured], i) => ({
      id: REVIEW_PUBLIC_EVENT_IDS[i],
      title,
      description,
      location,
      building,
      category,
      start_at: sydneyAt(now, days, start),
      end_at: sydneyAt(now, days, end),
      all_day: false,
      is_featured: featured,
      priority: featured ? 80 : 50,
      deleted_at: null,
    }),
  );
}
