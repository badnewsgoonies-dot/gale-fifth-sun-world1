// Physics
export const GRAVITY = 980;
export const PLAYER_SPEED = 300;
export const JUMP_VELOCITY = -520;
export const WALL_SLIDE_SPEED = 60;
export const WALL_JUMP_X = 350;
export const WALL_JUMP_Y = -480;
export const DASH_SPEED = 600;
export const DASH_DURATION = 150; // ms

// Timing
export const BEAT_BPM_DEFAULT = 120;
export const PERFECT_WINDOW = 50;   // ms
export const CLOSE_WINDOW = 150;    // ms
export const HIT_MERCY_IFRAME = 200; // ms

// Dash iframes by timing
export const DASH_IFRAME_MISS = 0;
export const DASH_IFRAME_CLOSE = 100;
export const DASH_IFRAME_PERFECT = 250;

// Combat
export const WIND_SLICE_DAMAGE = 10;
export const CLOSE_MULT = 1.1;
export const PERFECT_MULT = 1.25;
export const COMBO_4_BONUS = 30;
export const PARRY_WINDOW = 150;
export const PARRY_STAGGER = 500;
export const CONSECUTIVE_PARRY_BONUS_COUNT = 4;
export const CONSECUTIVE_PARRY_HEAL = 15;

// Gale
export const GALE_MAX_HP = 100;
export const GALE_START_HP = 100;

// Enemies
export const PETAL_SPRITE_HP = 20;
export const VINE_LASHER_HP = 40;
export const STONE_SENTINEL_HP = 60;
export const HUMMINGBIRD_HP = 30;
export const XOCHIPILLI_HP = 300;  // 100 per phase

// Room dimensions
export const TILE_SIZE = 32;
export const ROOM_MAX_WIDTH = 40;   // tiles
export const ROOM_MAX_HEIGHT = 25;  // tiles
