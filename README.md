# Enough News: a daily news digest that ends, with news from 150 countries

[![test](https://github.com/techwithhanis/enough-news/actions/workflows/test.yml/badge.svg)](https://github.com/techwithhanis/enough-news/actions/workflows/test.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-0f5f43)](LICENSE)

**The ten stories worth your time today. Then it stops.** Enough News reads your RSS feeds, Hacker News, Google News, Mastodon, Bluesky, Telegram and more, puts every report of the same event together, and makes you one page each morning. A second page has the biggest story from each country in the world. No API key, no server, no account, no infinite scroll.

<img src="docs/preview.png" width="100%" alt="Three phone screens: the day's stories with the reason each was picked, one story from each country with a search box, and the green ending that says That's enough">

[**See today's page**](https://techwithhanis.github.io/enough-news/) · [**News from every country**](https://techwithhanis.github.io/enough-news/world.html) · [Get your own](#get-your-own-page) · [Sources](#where-it-can-read-from) · [How it picks](#how-it-picks) · [FAQ](#faq)

Try it now in a terminal, with nothing to install:

```
npx github:techwithhanis/enough-news
```

## Why another news reader

- **It ends.** Ten stories, a count of how many are left, and a last screen that lets you go.
- **One event, one story.** On 30 December 2026 it folded 32 reports of the same spacewalk into a single line. You see the headline, "32 places have it", and links to the others.
- **The whole world, by name.** Write `country: Kenya` or `country: Bolivia` and its news joins your ten. Write `world yes` and you get a page with one story per country: 152 countries and territories on 30 December 2026, from Mongolia to the Solomon Islands.
- **It says why.** "You asked for privacy · 4 places have it · 490 points on Hacker News." No mystery algorithm.
- **No AI needed.** Plain rules you can read pick the stories. If you want a sentence on why each one matters, plug in any AI service, and if that service is down the news still comes out.
- **One file to change.** It is called `news.txt` and it is written in plain words.
- **It never tells you the same thing twice.** Yesterday's stories don't come back.

## Get your own page

You need a free GitHub account. It works from a phone browser too.

1. [Make a new public repository](https://github.com/new).
2. Add a file called `news.txt` with what you care about:

   ```
   I care about:
   electric cars
   open source
   cricket

   Never show:
   crypto

   Read from:
   hackernews
   google: electric cars
   https://www.theverge.com/rss/index.xml

   Settings:
   stories 10
   language en
   timezone Asia/Kolkata
   ```

3. Add a file called `.github/workflows/news.yml` with [this in it](docs/daily.yml).
4. Under **Settings → Pages**, set **Source** to **GitHub Actions**.
5. Under **Actions → Enough News**, press **Run workflow**. After that it runs every morning by itself.

If your page shows this kind of text instead of news, step 4 still says "Deploy from a branch".

On a computer, `npx github:techwithhanis/enough-news init` writes both files for you.

## Where it can read from

| Write this under `Read from:` | You get |
| --- | --- |
| `https://…` | Any RSS or Atom feed |
| `hackernews`, `lobsters` | The front page, with points |
| `country: Kenya` | News about any of 225 countries and territories, from papers all over the world |
| `google: electric cars` | Google News for those words, from the last day |
| `mastodon: #linux` or `mastodon: @name@server` | A tag or a person |
| `bluesky: @name.bsky.social` | A person's posts |
| `telegram: channelname` | A public channel |
| `github: owner/repo` | New releases |
| `arxiv: language model` | New papers |
| `devto: webdev` | The day's top posts on DEV |
| `youtube: UC…` | A channel, by its ID |
| `reddit: programming` | A subreddit, [when Reddit allows it](#what-it-cant-do) |

If a source fails, the others still come out, and the page tells you which one failed and why.

## Get it where you already are

- **Email or phone notification:** write `issue yes` under `Settings:`. Each morning's news becomes a GitHub issue in your repository. Watch the repository and GitHub emails it to you, with no mail server to set up.
- **Slack, Discord, Telegram or your own service:** save the address as a repository secret called `WEBHOOK_URL`. For Telegram it is `https://api.telegram.org/bot<token>/sendMessage?chat_id=<id>`.
- **A feed reader:** your page has an RSS feed at `feed.xml`.
- **Your own code:** `latest.json` and `latest.md` are next to it.

## Make it yours

Under `Settings:` you can also write `title My morning`, `hours 48`, and `footer` followed by your own line. An address in it becomes a link.

## News from every country

Add one line under `Settings:`

```
world yes
```

and your site gets a `world.html` page with the biggest story from each country, a search box, and `world.json` for your own code.

The news comes from [the GDELT Project](https://www.gdeltproject.org/), which reads papers across the world and publishes what it read every fifteen minutes. Enough News takes 24 of those files, works out which country each headline is really about, and picks the one most papers carry. No key, and nobody is asked 200 questions. When a small country is not in the news today, its last story stays for up to a week, with its date.

## Languages

English, हिन्दी, ਪੰਜਾਬੀ, اردو, Español, 中文 and 한국어. Set `language hi` and the page, the dates and Google News follow. Headlines stay in the language they were written in. [Add yours](CONTRIBUTING.md), it is about fifteen lines.

## How it picks

1. Drops anything older than your `hours`, anything on your `Never show:` list and anything from the last week's pages.
2. Groups headlines about the same event. Rare words count for more than common ones, and headlines with different version numbers stay apart.
3. Gives points for matching what you care about, for how many places report it, for how well it did where people vote, and for being recent.
4. Takes the best, then marks down stories from the same place or on the same topic, so one loud subject can't fill the page.
5. Stops at your number, or sooner on a quiet day.

It is all in [`src/pick.js`](src/pick.js). Topics of two or three words work better than one: "space station" finds what you mean, and "space" also finds parking.

## Optional AI notes

Set three environment variables in the workflow and each story gets one sentence on why it matters, in your language:

```yaml
env:
  AI_KEY: ${{ secrets.AI_KEY }}
  AI_MODEL: the-model-you-use
  AI_URL: https://api.openai.com/v1 # or any OpenAI-compatible address, such as a local Ollama
```

It costs one request a day. The AI never chooses the stories. Only the headlines and short descriptions are sent.

## How it compares

| | Enough News | [Horizon](https://github.com/Thysrael/Horizon) | A feed reader |
| --- | --- | --- | --- |
| Needs an AI model | No | Yes, a key, a ChatGPT plan or a local one | No |
| Set up | Two text files | Python and a config file | An app or a server |
| Picks for you | Rules you can read | An AI model, with your own rubrics | No |
| Same event, once | Yes | Yes | Rarely |
| Deep summaries, background research, WeChat and X | No | Yes | No |
| Ends | Yes | Yes | No |

Horizon does much more, and if you want an AI editor that researches each story, use it. Its users' questions about keys, Reddit and languages are what this project started from. The code here is our own, written from scratch.

## What it can't do

- **It doesn't understand the news.** It matches words and counts. Now and then it will pick something dull or keep two reports of one event apart. [Send us the headlines](https://github.com/techwithhanis/enough-news/issues/new/choose) when it does.
- **Reddit mostly refuses readers without a login.** When it does, the page says so. We don't go around it.
- **World news is English-language papers for now**, so a headline about Peru may come from a paper in Brazil or Britain, and some small countries are missing on any one day. Which country a story is about is worked out by rules, and they are sometimes wrong.
- **X, Facebook and Instagram** have no open way in, so they are not here.
- Some sites block requests from GitHub's servers. You will see "won't let us in" next to their name.
- GitHub sometimes starts scheduled runs late, by minutes or more.

## FAQ

**Where can I get news from every country for free, without an API?**
[Here, every morning](https://techwithhanis.github.io/enough-news/world.html). You can also run your own copy or read [`world.json`](https://techwithhanis.github.io/enough-news/world.json).

**Is there a free daily news digest without an API key?**
Yes, this is one. It runs on GitHub Actions, which is free for public repositories.

**Can I get a daily RSS digest by email?**
Yes. Turn on `issue yes` and GitHub emails you each morning's list.

**Can I run it myself, without GitHub?**
Yes. `npx github:techwithhanis/enough-news build` makes a `site` folder you can put on any web host. Run it from cron. It needs Node 20 or newer and nothing else.

**Is my reading private?**
What you tap is remembered only in your own browser. There is no tracking and no script from anywhere else. In a public repository, `news.txt` itself is public.

**Can I have more than ten stories?**
`stories 20` works, up to 50. Ten is the point, though.

**Does it copy articles?**
No. It shows the headline, a line or two that the feed itself offers, and a link to the original.

## Contributing

Bad picks, new languages and new sources are all welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

Want something like this built for your business? [Tell us your idea](https://techwithhanish.com/?utm_source=github&utm_medium=readme&utm_campaign=enough-news).

World news from [the GDELT Project](https://www.gdeltproject.org/).

Made by **Shilpa Rani**, founder of [Tech With Hanish](https://techwithhanish.com), a software team that builds web, desktop, Android and iOS apps. [MIT licensed](LICENSE).

Also free from us: [Bad Day](https://github.com/techwithhanis/bad-day) shows your website on a cracked phone in the sun, and [Quick Question](https://github.com/techwithhanis/quick-question) keeps AI slop pull requests out of your review queue.
