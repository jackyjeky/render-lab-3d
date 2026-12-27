import {Composition} from 'remotion';
import episodeJson from '../episodes/episode_01.json';
import {EpisodeVideo} from './Episode';
import {assertEpisode, episodeDurationInFrames} from './episode';
import type {Episode, WordEvent} from './episode';

assertEpisode(episodeJson);

export interface EpisodeProps {
  episode: Episode;
  words: WordEvent[];
}

const defaultProps: EpisodeProps = {episode: episodeJson, words: []};

export const RemotionRoot = () => (
  <Composition
    id="Episode"
    component={EpisodeVideo}
    width={defaultProps.episode.format.width}
    height={defaultProps.episode.format.height}
    fps={defaultProps.episode.format.fps}
    durationInFrames={episodeDurationInFrames(defaultProps.episode)}
    defaultProps={defaultProps}
    calculateMetadata={({props}) => {
      assertEpisode(props.episode);
      return {
        durationInFrames: episodeDurationInFrames(props.episode),
        width: props.episode.format.width,
        height: props.episode.format.height,
        fps: props.episode.format.fps,
      };
    }}
  />
);
