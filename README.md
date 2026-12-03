# SCLOM LeadHunter

Private, human-reviewed lead discovery and outreach workspace for SCLOM Services and Bajwa Industries.

## Cloud discovery

- Cloud discovery runs every four hours, around the clock, from Supabase. Your laptop does not need to stay on.
- Each four-hour cycle performs four basic public-web searches: **three Bajwa Industries searches** (worldwide fabric buyers, Pakistan/South Asia, and international markets) and **one rotating SCLOM channel**.
- This allocates 75% of scheduled search requests to Bajwa. Six cycles per day equal 24 searches/day, or approximately 720 basic searches in a 30-day month.
- Bajwa searches target fleece, rib, single jersey, interlock, knitted fabrics, 100–500 GSM, hoodie and garment fabric buyers, sourcing teams, apparel brands and garment manufacturers. Pakistan and worldwide markets are included.
- Duplicate protection checks saved leads in the same workspace using normalized email, source URL, website and business name before inserting. Database fingerprint uniqueness provides an additional safeguard.
- Search results are public-web results from Tavily. The worker does not access private social profiles, and it does not send messages. Every new prospect is saved as **Needs Review** for human verification.
- Tavily API usage, availability and any paid limits are controlled by the provider. At four basic searches every four hours, estimated usage is 720 searches per 30-day month.

## Setup

Follow [CLOUD_SETUP.md](CLOUD_SETUP.md) to configure Supabase, Tavily, Edge Function secrets and the cloud schedule.
