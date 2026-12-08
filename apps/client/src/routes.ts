/** Every client route. Screens and links use these instead of repeating the strings. */
export const ROUTES = {
  home: '/',
  login: '/login',
  register: '/register',
  play: '/play',
  /** The Phase 1 test fight (task P1-C5). */
  testFight: '/play/test-fight',
  leaderboard: '/leaderboard',
  /** The tutorial tab (task P4-C3). */
  howToPlay: '/how-to-play',
  profile: '/profile',
  /** The browser determinism self-check (task P2-D2). Not in the navigation. */
  selfcheck: '/selfcheck',
  /** The demo screens at their most crowded, for the layout test (task P3-C5). Not in the navigation. */
  layoutCheck: '/layout-check',
  artDemo: '/art-demo',
} as const;
