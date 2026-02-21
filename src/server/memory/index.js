/**
 * Kai Memory System V5 - Memory Index Module
 * Exports all memory modules for easy importing
 */

// Core memory modules
export * from './core.js';
export * from './longterm.js';
export * from './shortterm.js';
export * from './episodic.js';
export * from './working.js';
export * from './reflection.js';
export * from './reinforcement.js';

// Re-export for convenience
import * as core from './core.js';
import * as longterm from './longterm.js';
import * as shortterm from './shortterm.js';
import * as episodic from './episodic.js';
import * as working from './working.js';
import * as reflection from './reflection.js';
import * as reinforcement from './reinforcement.js';

export const memory = {
  core,
  longterm,
  shortterm,
  episodic,
  working,
  reflection,
  reinforcement
};

export default memory;
