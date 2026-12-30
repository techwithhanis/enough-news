# Contributing

There is nothing to install. `npm test` runs everything, and `node bin/enough-news.js` reads today's news with the default `news.txt`.

**It picked badly?** [Tell us](https://github.com/techwithhanis/enough-news/issues/new/choose) with the headlines. That is the most useful thing you can send.

**A new language.** Copy a block in `src/labels.js` and translate it. A test checks that nothing is missing. If you speak one of the languages already there and a line sounds wrong, please fix it.

**A new source.** Add it to `KINDS` in `src/sources.js`: an address, and a function that turns the reply into stories. It has to work without a login and without a key.

**Picking.** The rules are in `src/pick.js`. Change a number only with real headlines that show why, and add them as a test.

Please keep it free of dependencies.
