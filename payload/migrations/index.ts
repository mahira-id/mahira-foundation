import * as migration_20261109_131317_initial from './20261109_131317_initial';
import * as migration_20261109_132023_publications from './20261109_132023_publications';
import * as migration_20261109_164253_media from './20261109_164253_media';
import * as migration_20261110_175914_m3_02_roles_access from './20261110_175914_m3_02_roles_access';
import * as migration_20261115_054138_m3_07_publication_slugs from './20261115_054138_m3_07_publication_slugs';
import * as migration_20261115_181459_m3_08_publication_files from './20261115_181459_m3_08_publication_files';
import * as migration_20261117_055203_m3_09_about from './20261117_055203_m3_09_about';
import * as migration_20261117_182752_m3_11_learning_hub from './20261117_182752_m3_11_learning_hub';
import * as migration_20261118_143352_m3_13_toolkit_files from './20261118_143352_m3_13_toolkit_files';
import * as migration_20261129_120000_m4_media_prefix from './20261129_120000_m4_media_prefix';
import * as migration_20261215_193815_prelaunch_events from './20261215_193815_prelaunch_events';
import * as migration_20261215_224143_prelaunch_join from './20261215_224143_prelaunch_join';

export const migrations = [
  {
    up: migration_20261109_131317_initial.up,
    down: migration_20261109_131317_initial.down,
    name: '20261109_131317_initial',
  },
  {
    up: migration_20261109_132023_publications.up,
    down: migration_20261109_132023_publications.down,
    name: '20261109_132023_publications',
  },
  {
    up: migration_20261109_164253_media.up,
    down: migration_20261109_164253_media.down,
    name: '20261109_164253_media',
  },
  {
    up: migration_20261110_175914_m3_02_roles_access.up,
    down: migration_20261110_175914_m3_02_roles_access.down,
    name: '20261110_175914_m3_02_roles_access',
  },
  {
    up: migration_20261115_054138_m3_07_publication_slugs.up,
    down: migration_20261115_054138_m3_07_publication_slugs.down,
    name: '20261115_054138_m3_07_publication_slugs',
  },
  {
    up: migration_20261115_181459_m3_08_publication_files.up,
    down: migration_20261115_181459_m3_08_publication_files.down,
    name: '20261115_181459_m3_08_publication_files',
  },
  {
    up: migration_20261117_055203_m3_09_about.up,
    down: migration_20261117_055203_m3_09_about.down,
    name: '20261117_055203_m3_09_about',
  },
  {
    up: migration_20261117_182752_m3_11_learning_hub.up,
    down: migration_20261117_182752_m3_11_learning_hub.down,
    name: '20261117_182752_m3_11_learning_hub',
  },
  {
    up: migration_20261118_143352_m3_13_toolkit_files.up,
    down: migration_20261118_143352_m3_13_toolkit_files.down,
    name: '20261118_143352_m3_13_toolkit_files',
  },
  {
    up: migration_20261129_120000_m4_media_prefix.up,
    down: migration_20261129_120000_m4_media_prefix.down,
    name: '20261129_120000_m4_media_prefix',
  },
  {
    up: migration_20261215_193815_prelaunch_events.up,
    down: migration_20261215_193815_prelaunch_events.down,
    name: '20261215_193815_prelaunch_events',
  },
  {
    up: migration_20261215_224143_prelaunch_join.up,
    down: migration_20261215_224143_prelaunch_join.down,
    name: '20261215_224143_prelaunch_join'
  },
];
