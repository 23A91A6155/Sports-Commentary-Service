import {
  MatchState,
  MatchEvent,
  GoalEvent,
  CardEvent,
  SubstitutionEvent,
  Goal,
  Card,
  Substitution
} from '../types/index.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('ChangeDetector');

export class ChangeDetector {
  public static detectChanges(matchId: string, previous: MatchState | undefined, current: MatchState): MatchEvent[] {
    const events: MatchEvent[] = [];

    if (!previous) {
      logger.debug(`No previous state for ${matchId}, emitting all events`);
      
      current.goals.forEach(g => events.push({
        type: 'goal',
        matchId,
        team: g.team,
        player: g.player,
        minute: g.minute,
        score: g.score
      }));

      current.cards.forEach(c => events.push({
        type: 'card',
        matchId,
        team: c.team,
        player: c.player,
        minute: c.minute,
        cardType: c.cardType
      }));

      current.substitutions.forEach(s => events.push({
        type: 'substitution',
        matchId,
        team: s.team,
        playerIn: s.playerIn,
        playerOut: s.playerOut,
        minute: s.minute
      }));

      return events;
    }

    // Compare goals
    const prevGoalsStr = previous.goals.map(g => `${g.team}|${g.player}|${g.minute}`);
    current.goals.forEach(g => {
      const gStr = `${g.team}|${g.player}|${g.minute}`;
      if (!prevGoalsStr.includes(gStr)) {
        events.push({
          type: 'goal',
          matchId,
          team: g.team,
          player: g.player,
          minute: g.minute,
          score: g.score
        });
      }
    });

    // Compare cards
    const prevCardsStr = previous.cards.map(c => `${c.team}|${c.player}|${c.minute}|${c.cardType}`);
    current.cards.forEach(c => {
      const cStr = `${c.team}|${c.player}|${c.minute}|${c.cardType}`;
      if (!prevCardsStr.includes(cStr)) {
        events.push({
          type: 'card',
          matchId,
          team: c.team,
          player: c.player,
          minute: c.minute,
          cardType: c.cardType
        });
      }
    });

    // Compare substitutions
    const prevSubsStr = previous.substitutions.map(s => `${s.team}|${s.playerIn}|${s.playerOut}|${s.minute}`);
    current.substitutions.forEach(s => {
      const sStr = `${s.team}|${s.playerIn}|${s.playerOut}|${s.minute}`;
      if (!prevSubsStr.includes(sStr)) {
        events.push({
          type: 'substitution',
          matchId,
          team: s.team,
          playerIn: s.playerIn,
          playerOut: s.playerOut,
          minute: s.minute
        });
      }
    });

    if (events.length > 0) {
      logger.info(`Detected ${events.length} new events for match ${matchId}`);
    }

    return events;
  }
}
