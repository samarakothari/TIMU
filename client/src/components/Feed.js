import React from 'react';
import SwipeDeck from './SwipeDeck';

/**
 * Posts from a useInfinite() state, shown ONE AT A TIME (swipe or Previous/Next).
 * TIMU never shows a list of posts: every post gets the whole screen.
 */
export default function Feed({ feed, empty, hideCommunity }) {
  return <SwipeDeck feed={feed} empty={empty} hideCommunity={hideCommunity} />;
}
