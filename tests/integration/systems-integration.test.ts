import { describe, expect, it } from 'vitest';
import { AudioManager } from '../../src/audio';
import { BeatManager } from '../../src/beat';
import CombatEngine from '../../src/combat';
import { RoomSpawnManager } from '../../src/enemies';
import InputStateManager from '../../src/input';
import { createInitialProgress, getRoom } from '../../src/levels';
import { PhysicsEngine } from '../../src/physics';

describe('systems integration bootstrap', () => {
  it('instantiates core gameplay systems without throwing', () => {
    expect(() => {
      const progress = createInitialProgress({ unlockedAbilities: ['windSlice', 'dash'] });
      const room = getRoom(progress.currentRoom);

      const beat = new BeatManager({
        bpm: 120,
        startTime: 0,
        getCurrentTime: () => 0,
      });

      const audio = new AudioManager({
        audioContext: null,
        autoStartAmbient: false,
        onBpmChange: (bpm) => beat.setBpm(bpm, 0),
      });

      const input = new InputStateManager();
      const physics = new PhysicsEngine();
      const combat = new CombatEngine({
        health: progress.health,
        maxHealth: progress.maxHealth,
      });
      const spawnManager = new RoomSpawnManager();

      const spawned = spawnManager.spawnRoom(room.id);
      const enemyBoxes = spawned.map((enemy) => ({
        x: enemy.position.x - 12,
        y: enemy.position.y - 12,
        width: 24,
        height: 24,
      }));

      const inputSnapshot = input.update({
        now: 0,
        grounded: false,
        touchingWall: false,
        verticalVelocity: 0,
        abilities: progress.unlockedAbilities,
      });

      const timing = beat.getTimingAccuracy(0);
      combat.windSlice({
        target: spawned[0]?.id ?? 'dummy-target',
        timing,
      });

      physics.stepPlayer({
        body: {
          bounds: { x: 32, y: 32, width: 20, height: 28 },
          velocity: { x: 0, y: 0 },
          acceleration: { x: 0, y: 0 },
        },
        tiles: room.tiles,
        deltaSeconds: 1 / 60,
        enemies: enemyBoxes,
        playerAttacks: [{ x: 40, y: 40, width: 24, height: 18 }],
        enemyAttacks: [{ x: 50, y: 50, width: 16, height: 16 }],
      });

      audio.handleBeat({
        beatNumber: 1,
        measureBeat: 1,
        timestamp: 0,
      });
      audio.playWindSlice(1);
      audio.setBossEncounterActive(true, 1);
      audio.update();
      audio.dispose();

      beat.update(0);

      expect(inputSnapshot.state).toBeTypeOf('string');
      expect(spawned.length).toBeGreaterThan(0);
    }).not.toThrow();
  });
});
