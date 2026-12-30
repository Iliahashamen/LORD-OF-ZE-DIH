import { describe, expect, it } from 'vitest';
import { demoContext, openSession, sessionFood, toggleItem, toggleSquad, tryFight } from '../src/army-prep/state';

describe('army prep session', () => {
  it('caps Farms at three squads and counts food', () => {
    let session = openSession('rizhon-farms', demoContext('humans'));
    session = toggleSquad(session, 'militia');
    session = toggleSquad(session, 'swordsmen');
    session = toggleSquad(session, 'archers');
    expect(session.selected).toHaveLength(3);
    expect(sessionFood(session)).toBe(5);
    session = toggleSquad(session, 'spearmen');
    expect(session.selected).toHaveLength(3);
    expect(session.note).toBe('capFull');
  });

  it('lets the Castle gate take four squads and two relics', () => {
    let session = openSession('castle-gate', demoContext('orcs'));
    for (const unit of ['grunts', 'axeThrowers', 'brutes', 'wolfRiders'] as const) {
      session = toggleSquad(session, unit);
    }
    session = toggleItem(session, 'yablaka');
    session = toggleItem(session, 'ringOfJu');
    session = toggleItem(session, 'braceletOfSoften');
    expect(session.selected).toHaveLength(4);
    expect(session.items).toEqual(['yablaka', 'ringOfJu']);
    const fight = tryFight(session);
    expect(fight.loadout?.districtId).toBe('castle-gate');
    expect(fight.loadout?.heroId).toBe('zaziBazazi');
    expect(fight.loadout?.items).toHaveLength(2);
    expect(fight.battle?.districtId).toBe('hall');
    expect(openSession('hall', demoContext('humans')).districtId).toBe('castle-gate');
    expect(fight.battle?.hero.abilities.length).toBeGreaterThan(0);
    expect(fight.battle?.itemEffects).toHaveLength(2);
  });

  it('refuses Fight with an empty army', () => {
    const fight = tryFight(openSession('farms', demoContext('humans')));
    expect(fight.loadout).toBeNull();
    expect(fight.session.note).toBe('needSquad');
  });
});
