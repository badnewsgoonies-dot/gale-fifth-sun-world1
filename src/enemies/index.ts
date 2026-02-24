import { applyEnemyDamage, createEnemyState, tickEnemyAI, tickXochipilliAI } from './stateMachine';
import { RoomSpawnManager } from './spawns';

export * from './types';
export * from './definitions';
export * from './stateMachine';
export * from './spawns';

export const Enemies = {
  createEnemyState,
  tickEnemyAI,
  tickXochipilliAI,
  applyEnemyDamage,
  RoomSpawnManager,
};

export default Enemies;
