# Why We Moved To Postgres

In today's fast-paced landscape, it's worth noting that databases play a pivotal role in everything we do. We delved into the options — and honestly, the results were a game-changer for the whole team.

We were on MySQL 5.7 for six years. Not just slow. Not just expensive. Painful. Query latency on the orders page sat at 120ms, and replication lag hit 40 seconds during every big sale. Our on-call engineers dreaded Black Friday, and our customers noticed the checkout stalls.

We looked at three options: tuning MySQL, moving to a managed MySQL, or moving to Postgres. Postgres won because of its query planner, its JSON support, and the fact that our reporting team already used it.

After a three-week migration, the orders page loads in 35ms. Replication lag is gone. It's not just about speed, it's about trust. That's the whole point.

At the end of the day, Postgres serves as a testament to the power of open source, highlighting its commitment to developers everywhere. We couldn't be more excited about what comes next!
