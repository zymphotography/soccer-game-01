// Backyard Cup: every number that shapes the match lives here, so tuning the game
// means editing this file and nowhere else.
export const VIEW_W = 960;
export const VIEW_H = 600;
export const STEP = 1 / 60;

// The scoreboard strip sits above the pitch; the pitch is the green below it.
export const SCORE_H = 56;
export const PITCH = { left: 44, top: 76, right: 916, bottom: 580 };
export const PITCH_W = PITCH.right - PITCH.left;
export const PITCH_H = PITCH.bottom - PITCH.top;
export const CENTRE = { x: (PITCH.left + PITCH.right) / 2, y: (PITCH.top + PITCH.bottom) / 2 };

// A goal mouth is 132 px tall, centred on the pitch; the net sticks out 20 px.
export const GOAL_MOUTH = 132;
export const GOAL_DEPTH = 20;
export const GOAL_TOP = CENTRE.y - GOAL_MOUTH / 2;
export const GOAL_BOTTOM = CENTRE.y + GOAL_MOUTH / 2;
export const CROSSBAR_Z = 28;
export const POST_R = 5;

export const MATCH_SECONDS = 120;
export const GOAL_PAUSE = 2.4;
export const KICKOFF_PAUSE = 0.8;
export const THROWIN_PAUSE = 0.7;

export const PLAYER_R = 13;
export const BALL_R = 7;
export const WALK_SPEED = 170;
export const SPRINT_SPEED = 248;
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 34;
export const STAMINA_REGEN = 20;
export const STAMINA_FLOOR = 20;

export const PASS_SPEED = 410;
export const SHOT_BASE = 320;
export const SHOT_EXTRA = 340;
export const SHOT_CHARGE_TIME = 0.9;
export const SHOT_LIFT = 270;
export const BALL_FRICTION = 380;
export const BALL_GRAVITY = 900;
export const PICKUP_SPEED = 320;
export const PICKUP_Z = 16;
export const PICKUP_R = 19;
export const TACKLE_R = 26;
export const TACKLE_TIME = 0.3;

export const TEAMS = [
  {
    name: 'Ember Foxes',
    short: 'EMBER',
    shirt: '#e8492f',
    trim: '#ffb03a',
    socks: '#7a1d0e',
    attacks: 1, // red attacks the right-hand goal
  },
  {
    name: 'Harbor Blues',
    short: 'HARBOR',
    shirt: '#2f6fe8',
    trim: '#9fd0ff',
    socks: '#12294f',
    attacks: -1, // blue attacks the left-hand goal
  },
];

// Kickoff shape per team, as fractions of the pitch (x across, y down), from the
// goalkeeper out: 1 keeper, 2 defenders, 2 forwards. The away shape is mirrored.
export const FORMATION = [
  { role: 'GK', x: 0.05, y: 0.5 },
  { role: 'DF', x: 0.26, y: 0.26 },
  { role: 'DF', x: 0.26, y: 0.74 },
  { role: 'FW', x: 0.47, y: 0.32 },
  { role: 'FW', x: 0.47, y: 0.68 },
];

export const SCREENS = {
  TITLE: 'title',
  PLAY: 'play',
  PAUSED: 'paused',
  OVER: 'over',
};

// Events the world reports each step, as a bitmask main.js can listen to.
export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;
export const EVENT_KICK = 4;
export const EVENT_WHISTLE = 8;
export const EVENT_STEAL = 16;
export const EVENT_THROWIN = 32;
export const EVENT_SHOT = 64;

export const BEST_KEY = 'backyard-cup-best';
