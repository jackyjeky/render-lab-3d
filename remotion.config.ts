import {Config} from '@remotion/cli/config';
import {availableParallelism} from 'node:os';

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
Config.setCodec('h264');
Config.setPixelFormat('yuv420p');
Config.setAudioCodec('aac');
Config.setAudioBitrate('192k');
Config.setCrf(18);
Config.setConcurrency(Math.min(4, availableParallelism()));
