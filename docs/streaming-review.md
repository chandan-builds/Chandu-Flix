# ChanduFlix playback review

Obscura checked the [FMHY video directory](https://fmhy.net/video) from Streaming Sites through Film Archives, stopping before Live TV / Sports. This covers the movie and series sections, specialty catalogs, mirrors and supporting links. It excludes apps, downloads, torrents and sports.

[The 599 URL results](streaming-review.csv) include 379 distinct first links from list entries. Obscura reported 282 successful requests and 97 failures in that batch. A separate HTML pass included another 220 links. It failed on 117 of the 599 URLs. A blank primary status can mean an extra link or a transport failure. A received page can be a challenge, redirect or error.

The keyword column records literal page-source matches. Of 55 pages mentioning ad-free or no ads, 11 also contained terms such as window.open, popunder or adsbygoogle. Neither kind of match proves what happens on Play. This scan did not play every site's videos. Network results, ad campaigns and available titles can vary.

## Selection

- Nexa mentioned no ads in footer keywords. I found no documented embed there.
- Fli.cx linked to [Beamcube](https://embed.beamcube.top/) and showed an enabled Ads switch. In a sandboxed Chrome test, Sintel showed connection trouble and Sherlock Holmes did not expose a playing video. Neither was added as a provider.
- [Internet Archive](https://archive.org/details/moviesandfilms) offers direct media files. The app plays the files in its own video element, without loading the host's page, scripts or popup controls. Other catalog titles keep their existing providers. No catalog-wide ad guarantee is implied.

| Film or series | Tested video dimensions | Playback check in Chrome |
| --- | --- | --- |
| [Big Buck Bunny](https://archive.org/details/BigBuckBunnyFULLHD60FPS) | 1920 × 1080 | Started |
| [Sintel](https://archive.org/details/Sintel) | 2048 × 872 | Started |
| [Cosmos Laundromat](https://archive.org/details/CosmosLaundromatFirstCycle) | 1920 × 804 | Started |
| [Tears of Steel](https://archive.org/details/Tears-of-Steel) | 1920 × 800 | Started |
| [Sherlock Holmes (1954)](https://archive.org/details/SherlockHolmes1954) | 490 × 360 | Episodes 1 and 2 started. The manifest maps all 39 episodes by number. |

No popup was observed during the six startup checks. These checks do not establish uninterrupted playback for the entire runtime. The four shorts are Blender open movies, credited to their filmmakers and the [Blender Foundation](https://studio.blender.org/films/). The series is available in standard definition.

## Interface

The homepage places search, a featured title and direct playback above the fold. The filters switch between all trending titles, movies and series. At phone widths the navigation wraps and rows support swiping. At desktop widths overflow adds arrow controls. Discovery failure offers Retry and leaves the independent archive row usable for browsing. Title details require TMDB. Player availability and retries remain separate from discovery.

## Recent-release playback tests

Obscura opened player pages and attempted playback through its browser interface. It reported unsupported HLS on FMFAU and a missing browser key-generation capability on CineSrc. Even the known-good Sintel control reported zero decoded dimensions and no time advancement in Obscura. Chrome played that same control at 2048 × 872. The following results use Chrome to measure actual decoded frames.

The FMHY 4K group included Cno, Nexa, Watched and ZXCStream. Cno played through CineSrc. Nexa could not find the selected title, Watched stalled, and ZXCStream's player rejected the sandbox. Among 1080p listings, GreyBox and NOVA refused framing. CineBros played a 20-minute stream for a film listed as over two hours. Cineruv did not reach playback during the automated interaction. Beamcube had inconsistent results and one of its working sources was CineSrc. These were short sample tests, not exhaustive availability checks.

ChanduFlix uses [CineSrc's documented iframe](https://cinesrc.st/docs) directly as an optional fallback. The app requires a separate Start CineSrc action. The sandbox does not grant popups or top-level navigation. Keep those restrictions in place. The tests confirmed blocked popup attempts. No windows opened, the top page stayed in place, and the player closed normally. Ads within the player or video cannot be ruled out.

| ChanduFlix title | Highest sampled frame size in the six-title run |
| --- | --- |
| The Further Mis-Adventures of Cliff Booth | 1920 × 1080 |
| Frisco King S1 E1 | 1920 × 1080 |
| Harry Potter S1 E1 | 1920 × 873 |
| Avengers Doomsday | 1920 × 800 |
| Spider-Man Brand New Day | 1280 × 534 |
| Tantara S1 E1 | 1280 × 720 |

The six samples advanced to approximately 13–15 seconds and decoded over 300 frames each. Resolution changed during playback. Dimensions alone do not establish source fidelity. The Avengers player menu included CAM options. No 4K frames were verified. A later title-page load timed out once and succeeded on retry. Movies use the last 30 days of digital releases and series use the last seven days of air dates. Catalog listings do not guarantee playback.

## 4K follow-up

The native player keeps the default library file and adds alternate HTTPS files in Servers. On browsers using hls.js, Settings offers a video quality selector when a playlist exposes multiple resolutions. Auto remains the default. Safari-style native HLS can manage quality internally.

| Check | Result |
| --- | --- |
| [Big Buck Bunny](https://archive.org/details/big-buck-bunny-4k-60fps) | Switched from the original 1080p option to 3840 × 2160. Chrome reported 246 decoded frames after 4 seconds. CineSrc was also present. |
| [Charge](https://archive.org/details/charge-blender-open-movie-1608p) | 3840 × 1608 widescreen. Chrome reported 52 frames after 2 seconds. |
| HLS selector | A mock master playlist verified 1080p, 2160p and Auto selection, including the 2160p playlist request. The two playback measurements above used real MP4 files. |
| [Mapple](https://mappletv.uk/) | Its advertised mapple.fun watch URLs refused cross-origin framing with X-Frame-Options SAMEORIGIN. |
| [VidCore](https://vidcore.org/) | The player contained a nested betting-site frame. Repeated sandbox tests failed to advance past zero seconds on Interstellar, Spider-Man and Frisco King. |
| [VidRift](https://vidrift.net/docs/) | The integration guide expressly excludes sandboxed playback. |

No new remote iframe met the playback and advertising criteria. The existing providers and popup restrictions remain in place. No third-party one-ad guarantee or 4K claim for new movies or series is implied.
