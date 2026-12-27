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
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={episodeDurationInFrames(defaultProps.episode)}
    defaultProps={defaultProps}
    calculateMetadata={({props}) => {
      assertEpisode(props.episode);
      return {durationInFrames: episodeDurationInFrames(props.episode)};
    }}
  />
);
