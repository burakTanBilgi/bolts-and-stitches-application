/* Starts the page's parts. Order matters: the line is laid out first, the light reads it and joins the ride,
   then the ride draws its first picture. */
import { layLine, startRide } from './ride';
import { startLight } from './light';
import { startLife } from './life';
import { startKeys } from './keys';
import { startMap } from './map';
import { startFull } from './full';

layLine();
startLight();
startRide();
startLife();
startKeys();
startMap();
startFull();
