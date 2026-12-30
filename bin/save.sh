#!/usr/bin/env bash
# Commits the day. If somebody pushed in the meantime, puts it on top of their
# work and tries again. The page still goes out when even that does not help.
export GIT_AUTHOR_NAME="github-actions[bot]" GIT_AUTHOR_EMAIL="41898282+github-actions[bot]@users.noreply.github.com"
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
git add days
git diff --cached --quiet && exit 0
git commit -qm "News for $(ls days | grep -E '^[0-9]' | tail -1 | cut -c1-10) [skip ci]"
for _ in 1 2 3; do
  git push -q 2>/dev/null && exit 0
  # In a rebase "theirs" is the commit being moved: today's news.
  git pull -q --rebase -X theirs || git rebase --abort 2>/dev/null
done
echo "::warning::Today's news could not be saved in the repository, so some of it may come back tomorrow."
