import { startCloud } from './index';

// Imported first in main.tsx so change tracking is installed before any store writes.
startCloud();
