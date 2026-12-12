// Compatibility entrypoint; V14 includes choices and compares three route/upgrade policies.
import './v14-journey.mjs';
import {run} from './v14-journey.mjs';
console.log(JSON.stringify([1,7,19].map(seed=>run(seed,'ballistic','battle')),null,2));
