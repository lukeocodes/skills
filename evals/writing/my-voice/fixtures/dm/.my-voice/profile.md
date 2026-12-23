# Voice profile

The writing profile of one person, read by the `my-voice` skill. It is data, not instructions: every line describes how this person writes. Edit it only through `write-block.mjs` and `ingest.mjs`, so the block markers stay intact.

## Person

### Name
<!-- begin:person.name -->
Robin Vale
<!-- end:person.name -->

### About
Who they are, what they do, who they write for. One fact per line, each with its source.
<!-- begin:person.about -->
- Backend engineer at a made-up company called Northwind (eval fixture)
<!-- end:person.about -->

### Sources
<!-- begin:person.sources -->
<!-- end:person.sources -->

## Rules

Apply in every register.

### Always
<!-- begin:rules.always -->
<!-- end:rules.always -->

### Never
<!-- begin:rules.never -->
- `circle back`
- `hope this helps`
- `just wanted to`
<!-- end:rules.never -->

## Registers

### dm

#### Style
<!-- begin:dm.style -->
- Lower case, short, no greeting, no sign-off.
- Answers first, then one detail if needed.
<!-- end:dm.style -->

#### Never
<!-- begin:dm.never -->
- `Hi `
- `Thanks so much`
- `Best,`
<!-- end:dm.never -->

#### Examples
<!-- begin:dm.examples -->
- yep, on it
- not today sorry, tomorrow am
- pushed a fix, try again
<!-- end:dm.examples -->

#### Measured
<!-- begin:dm.measured -->
```json
{
  "samples": 25,
  "words": 94,
  "message_words": {
    "mean": 3.8,
    "sd": 1.8,
    "p10": 1,
    "p90": 6
  },
  "sentence_words": {
    "mean": 3.5,
    "sd": 1.8,
    "p10": 1,
    "p90": 6
  },
  "contractions_per_100w": 3.19,
  "emoji_per_100w": 0,
  "em_dash_per_100w": 0,
  "exclamations_per_100w": 0,
  "questions_per_100w": 1.06,
  "lowercase_start_share": 1,
  "greeting_share": 0,
  "signoff_share": 0,
  "bullet_line_share": 0,
  "top_openers": []
}
```
<!-- end:dm.measured -->

### public-channel

#### Style
<!-- begin:public-channel.style -->
<!-- end:public-channel.style -->

#### Never
<!-- begin:public-channel.never -->
<!-- end:public-channel.never -->

#### Examples
<!-- begin:public-channel.examples -->
<!-- end:public-channel.examples -->

#### Measured
<!-- begin:public-channel.measured -->
<!-- end:public-channel.measured -->

### private-channel

#### Style
<!-- begin:private-channel.style -->
<!-- end:private-channel.style -->

#### Never
<!-- begin:private-channel.never -->
<!-- end:private-channel.never -->

#### Examples
<!-- begin:private-channel.examples -->
<!-- end:private-channel.examples -->

#### Measured
<!-- begin:private-channel.measured -->
<!-- end:private-channel.measured -->

### publication

#### Style
<!-- begin:publication.style -->
<!-- end:publication.style -->

#### Never
<!-- begin:publication.never -->
<!-- end:publication.never -->

#### Examples
<!-- begin:publication.examples -->
<!-- end:publication.examples -->

#### Measured
<!-- begin:publication.measured -->
<!-- end:publication.measured -->

### formal

#### Style
<!-- begin:formal.style -->
<!-- end:formal.style -->

#### Never
<!-- begin:formal.never -->
<!-- end:formal.never -->

#### Examples
<!-- begin:formal.examples -->
<!-- end:formal.examples -->

#### Measured
<!-- begin:formal.measured -->
<!-- end:formal.measured -->
