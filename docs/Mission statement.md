## Why I made Beansprout

AI has enabled developers (and non-developers) to execute on ideas at a pace unthinkable even a couple of years ago. "Can you build it?" is no longer the important question, because the answer is simply: "Yes. And by the time you've asked the question, two other people have already made a prototype, a third is already looking for venture capital funding". We're moving from a software scarcity, to software abundance. For audiences then, any piece of software they can imagine, probably exists more than once, and it becomes a difficult choice: choosing which of these many versions to use, or – even more difficult – which one deserves your hard-earned money.

This was the exact choice I faced in the first few days after my daughter was born: In the hospital they give you a piece of paper, on which you can write the time of the last diaper change. You've barely slept in days, you're overwhelmed with doctors and nurses giving you new information: You can't be expected to remember what your name is, let alone how long ago you last changed a diaper. That piece of paper is exactly the life raft you need. After the hospital, you discover an overwhelming wealth of baby-tracking apps, each with their own features, pros and cons and pricing plans. You still haven't slept properly and you yearn for the simplicity and comfort of that piece of paper. Sure: having a note in your phone could fulfill some of the same functions, but a nicer user-experience, some easy-to-configure defaults, etc, would go a long way.

I essentially vibe-coded the first version of this app, not paying attention to the internals, just telling the AI what I wanted and how I wanted it to look. After a few months of using it for my own child, and trying different alternatives, I felt like this was something other people could get the same benefit from that I got, and I made a different, better version. This time paying attention to make choices that I would want other companies to make. So that if I was a new parent, looking at the thousand-and-one options that all pretty much look the same, cost the same, and do the same thing, making a choice would be a little easier. 

So: what follows are those choices, I hope you can see the sense in them.

## Pricing and open access

This application is open source, meaning: if you want to host it yourself, you can. And anyone wishing to audit the code to see if it actually holds up to these lofty goals. I've also decided to make the app completely free and supported by donations only, but how long that lasts depends on how popular it gets (servers costs money, sadly).

## Human-centered

The people who install the app, and use it on a daily basis about the thing they probably care about most in their life: their child, will never be referred to as "users". "Users" is a software convention, an easy way to refer to people in their capacity as "entities that interface with your application". But since we know that social media companies knowingly, and extremely willingly, maximised the addictiveness of their product, the use of the term "user" gathers eerie connotations of drugs, an an addictive self-destructive cycle, as noted by computer scientist Edward Tufte. The words we choose matter, it provides a frame for us to think about the world, a model on which we map reality, so that it fits more easily in a database. But it is crucial, and at the same time frustratingly easy to forget that, as philosopher Alfred Korzybski said: "The map is not the territory". Our "Users" are human beings who have rich lives, and their interaction with this application represents but the tiniest fraction of it. So human beings who use this app are referred to as caregivers all the way through the codebase: To remind us that they aren't simply a "user", they're a person doing the noblest thing a person can do: Care for another person, and that their time, privacy, effort and humanity should be respected.  

## Speaking of Privacy

Caregivers data belongs to them. Simple as that. I'll never sell it, and you can always, easily and quickly, download a copy of your data to use in some other platform. I keep no tracking data on anyone. 

## AI usage and infrastructure

As I said earlier: AI is now an almost unmissable part of modern software development, there are developers more disciplined than I who refuse to use it, for good reasons. But the productivity increases it can provide cannot be denied. What can be questioned though is the way AI companies stomp through the world, disregarding everything from environmental concerns, copyright and any sort of financial sense. They'll happily burn the place to the ground if that means they'll be king of the ash-heap.  So in order to not feel bad about using AI in the development of this app: I..
* ..only rely on so called "open weight" models (free for anyone to use as opposed to closed models, run for profit)
* ..run those models on servers that are carbon negative (link to infomaniak documentation about sustainability).

Similary: the server the application API itself uses, runs on something called a leaf site (link to leafcloud documentation about leaf sites), which use their waste heat productively, instead of just using it without thinking. 

A sidenote/confession: this hasn't always been true. I started on regular hosting, with regular closed model AI and only switched later when I decided to make this widely available to the public. 