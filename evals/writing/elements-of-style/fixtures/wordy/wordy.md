# Release notes for the billing service

Due to the fact that the old invoice job was very slow, it was decided by the team that a rewrite would be done. In order to make it faster, the job was rewritten in Go, the run time dropped from 40 minutes to 6 minutes.

Having finished the rewrite, the job was deployed on 3 March. There is no doubt but that customers will notice that invoices arrive earlier, and this is a thing which matters to them.

The new job is not very expensive, it costs about $12 a month to run. It is used by the finance team and by support and by the customers themselves.
