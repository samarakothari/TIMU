/**
 * The hot take of the day. Each one comes with four characters who have already
 * voted, so the card never opens empty. They are always shown by name and
 * counted separately from people: we never invent votes from real users.
 *
 * Format: the take, then one line per character: + agrees / - disagrees, emoji, name | line
 */
const RAW = `
If they take 6 hours to reply but post a story, you're not busy, you're being ignored.
+ 👀 Their Story | Posted 2 minutes ago. At a café. With fries.
- 🤡 Your Hope | Maybe their thumbs only work on stories.
+ 🔋 Their Phone | I'm on 94%. I've been in their hand all day.
- 🧘 Your Calm Friend | Or they're eating fries. Let them eat fries.

Your best friend's crush is off limits forever. Even after they've moved on.
+ 📜 The Friend Code | Page one. Bold. Underlined.
- ⏳ Seven Years Later | It was CLASS 6. They ate glue.
+ 🔪 The Cake Knife | I've seen friendships end at birthdays.
- 🫣 The Crush | Do I get a vote?

Being left on read is worse than a straight-up no.
+ ✔️ Two Blue Ticks | We've ruined more evenings than rain.
- 🚪 A Straight-Up No | Say that again after you've met me.
+ 🛏️ Your Ceiling | They've been staring at me since 9pm.
- 🐢 Slow Replier | I replied in my head. It was lovely.

If you have to ask "are we still friends?", you already know.
+ 🔮 Your Gut | I sent you a memo in March.
- 📞 One Phone Call | I could fix this in four minutes.
+ 🪑 The Empty Seat Next To You | I didn't want to say anything.
- 🥲 The Other Friend | I thought YOU were annoyed with ME.

Everyone has a favourite friend in the group. Liars say they don't.
+ 🏆 The Favourite | I know. I've always known.
- 😇 The Group Mum | I love you all equally (it's Sam).
+ 📊 Your Chat List | I'm sorted by recent. I have proof.
- 🥔 The One Reading This Nervously | Haha yeah no favourites haha.

Liking a photo from 2019 by accident means you have to move countries.
+ ✈️ Your Passport | I'm ready. Grab the charger.
- 🥷 Quick Unlike | They saw nothing. (They saw it.)
+ 👍 Your Thumb | I slipped. I'd like a new identity.
- 📸 The 2019 Photo | Finally, somebody appreciates my fringe.

"I'm not mad" is the maddest sentence ever spoken.
+ 🌋 A Volcano | I also said I was fine.
- 🙂 The Person Saying It | I'm not. It's fine. Do what you want.
+ 🚨 The Full Stop | They used me on purpose. Run.
- 🧊 An Ice Cube | It felt pretty warm in there to me.

Your ex-best friend knows too much to be your enemy.
+ 🗄️ Your Secrets | We're in a folder. It has your name on it.
- 🤝 Basic Decency | They could just... not tell anyone?
+ 📸 That One Photo | I'm still in their camera roll.
- 🕊️ Peace | Nobody ever picks me.

People who say "I hate drama" are the director, producer and lead actor.
+ 🎬 The Director's Chair | It's got their name on it.
- 💅 The Person Who Hates Drama | I just think everyone should know what she said.
+ 🍿 Popcorn | Business is booming.
- 🐑 A Sheep | I really do hate drama. I live on a hill.

Typing for five minutes then sending "ok" is psychological warfare.
+ 💬 The Three Dots | I danced for five minutes. For THAT.
- 🗑️ The Deleted Essay | You're welcome. I was unhinged.
+ 🫀 Your Heart | I aged nine years.
- 🆗 "Ok" | I'm just happy to be included.

A crush disappears the second they like you back.
+ 🏃 Your Feelings | Oh no. It's real. Bye.
- 🥰 A Romantic | Skill issue. I'd have named the dog by now.
+ 🎈 The Crush | I peaked when they didn't know my name.
- 🧠 Your Brain | Or you just like panicking.

Soft launching someone is just showing off with extra steps.
+ ✋ The Mystery Hand | Forty people have zoomed in on my watch.
- 🤫 The Soft Launcher | It's PRIVATE. That's why I posted it.
+ 🔍 The Whole Class | We identified the sleeve in six minutes.
- 🍝 The Second Plate Of Pasta | I thought I was the main character.

If your friend's crush is a walking red flag, you're allowed to say it once. Once.
+ 🚩 The Red Flag | I'm not even hiding.
- 📢 The Honest Friend | Once an HOUR, surely.
+ 🎧 Your Friend's Ears | We closed after the first time.
- 🟢 A Green Flag | I'm right here. Nobody's looked at me since May.

The "nice" teacher is scarier than the strict one.
+ 😊 The Nice Teacher | I'm not angry. I'm just disappointed.
- 📏 The Strict Teacher | I have worked VERY hard on this face.
+ 🧎 The Class Clown | She was sad at me. I cried in PE.
- 🪟 The Classroom Window | One of them throws chalk. I know who I fear.

Whoever reminds the teacher about homework deserves a week of silence.
+ 🤐 The Whole Class | We've already started.
- ☝️ The Reminder Kid | Ma'am, they're being silent at me.
+ 🔔 The Bell | I was TWO SECONDS away.
- 📓 The Homework | Somebody finally cares about me.

Your crush noticed that embarrassing thing you did. They think about it too.
+ 🧠 Your Brain At 2am | THANK you. I've been saying this.
- 😴 Your Crush | What thing? I was thinking about a sandwich.
+ 🪜 The Stairs | I remember. I was there. You were on me.
- 🥪 The Sandwich | It's true. It's always about me.

Hoodies borrowed from friends are never going back. That's the law.
+ 🧥 The Hoodie | I live here now. I've got a drawer.
- 🥶 The Original Owner | It has been two WINTERS.
+ ⚖️ A Judge | Case closed. It looks better on you.
- 🧺 The Washing Machine | At least wash it before you keep it.

Posting "some people are so fake" means they want you to ask who.
+ 🎣 The Bait | Somebody please bite.
- 🙄 The Poster | If you know you know. (Ask me. ASK.)
+ 🕵️ Eleven Group Chats | We've narrowed it down to four people.
- 🪴 A Plastic Plant | Some of us are fake and doing our best.

You can tell everything about a person from how they act when they lose a game.
+ 🎲 The Board | I've been flipped. I've seen their soul.
- 😤 The Loser | It was RIGGED and I don't even CARE.
+ 🃏 The +4 Card | I bring out the real you.
- 🏅 Someone Who Always Wins | Couldn't tell you.

Getting ready with your friends is better than the actual party.
+ 🪞 The Mirror | Four people, one of me, two hours. Magic.
- 🎉 The Party | I hired a SPEAKER.
+ 🎶 The Getting Ready Playlist | I peaked in the bathroom.
- 🕗 The Friend Who Was On Time | I've been standing here since eight.

If your parents say "ask your father", you've already lost.
+ 📰 Dad Behind The Newspaper | Ask your mother.
- 🧠 A Master Negotiator | Ask gran. Always ask gran.
+ 🔁 A Roundabout | Welcome. You live here now.
- 👵 Gran | The answer is yes. Take some money.

Cousins are either your best friends or your sworn enemies. No in between.
+ 🎮 The One Controller | I decide which.
- 🧍 The Cousin You've Met Twice | Hi. It's me. In between.
+ 📈 Your Report Card | They show me to each other on purpose.
- 🥭 The Last Mango | I bring out both on the same day.

A two-person group project is a relationship and should be treated with that seriousness.
+ 💍 The Shared Folder | We share everything. Except the work.
- 👋 The One Doing Nothing | I think we should see other groups.
+ 📉 The Grade | I'm the child in this situation.
- 📎 A Paperclip | I'm just here to hold things together. I can't.

The seat you pick on day one is yours for life. Sitting in it is a declaration of war.
+ 🪑 The Seat | I know the shape of my person.
- 🆕 The New Kid | It's a chair???
+ ⚔️ War | Technically, yes. This is me.
- 👩‍🏫 The Seating Plan | Cute. Everybody up.

Whoever says "let's split the bill equally" ordered the most.
+ 🦞 The Expensive Thing | I came with a small flag in me.
- 😌 The Person Suggesting It | It's just EASIER.
+ 💧 The One Who Had Water | I'm paying ₹600 for tap.
- 🧮 The Calculator | I'm available. Nobody asked me.

Unfollowing someone quietly is louder than an argument.
+ 📉 Their Follower Count | 412. 411. WHO.
- 🍃 The Quiet Unfollower | It was a cleanse. A one-person cleanse.
+ 📱 A Screenshot | By lunch I was in nine chats.
- 🗣️ An Argument | I threw a shoe. Beat that.

A friend who tells you there's food in your teeth is worth ten who don't.
+ 🥬 The Spinach | I was there for THREE HOURS.
- 🙈 The Ten Friends | We were going to say. We just weren't.
+ 📸 The Class Photo | I'm permanent now.
- 🦷 The Tooth | I thought it was a nice accessory.

"Bro I'm so ugly" is only ever said by the best-looking person in the room.
+ 🪞 The Mirror | They've been smiling at me for an hour.
- 🤳 The Best-Looking Person | No I'm serious, look at this photo (it's perfect).
+ 😐 Everyone Else | What are we meant to say?
- 🐸 A Frog | I say it and I mean it. I also love me.

If someone says "don't tell anyone", they've already told four people.
+ 🤐 The Secret | I'm on a national tour.
- 🔒 The One Good Secret-Keeper | I'm still holding things from class 3.
+ 4️⃣ Person Number Four | Wait, I thought it was just me.
- 🧱 A Brick Wall | Tell me. I'm excellent at this.

Being "just friends" with your crush is an extreme sport.
+ 🪂 A Skydiver | I tried it once. Too scary.
- 😎 Totally Fine Friend | I'm FINE. Tell me more about your date.
+ 🎭 Your Poker Face | I'm exhausted.
- 🥉 Bronze Medal | It's still a medal?

Replying "k" should count as an act of war.
+ 🌡️ Your Phone | I felt the temperature drop.
- 👨 Dad | k
+ 🕊️ Peace Negotiator | We were SO close.
- 🔤 The Letter K | I'm just standing here.

The one who says "I haven't studied at all" is about to get the top mark.
+ 📚 Their Textbook | I'm on my third copy.
- 🙋 That Person | No honestly I'm going to fail (97).
+ 📝 The Marksheet | I have receipts.
- 🥔 A Potato | I also didn't study. I got a 4.

A voice note over one minute is a podcast, and I didn't subscribe.
+ 🎙️ A Real Podcast | Even I have an editor.
- 🗣️ Your Best Friend | Ok so to understand this we go back to 2019.
+ 👂 Your Left Ear | I've got other things on.
- ⏩ 2x Speed | Bring it on.

"We should hang out soon" means goodbye forever.
+ 📅 Your Calendar | Soon isn't one of my days.
- 🥹 An Optimist | We're getting coffee! In 2031!
+ 👻 Soon | I've never once turned up.
- 🧋 The Café | I saved you a table.

"No offence, but" has never once been followed by no offence.
+ 😬 The Next Sentence | I'm so sorry about me.
- 🙂 The Person Saying It | No offence, but that's wrong.
+ 🔥 Everyone In The Room | We all took a step back.
- 🦔 A Hedgehog | At least they warned you.

Making a new group chat without one person is a crime, and everyone in it is guilty.
+ 🕳️ The Missing Person | I can tell. You all laughed at nothing.
- 🎂 A Surprise Party | It was for THEM. I'm innocent.
+ 📛 The Group Name | It's just the old one with "real" added.
- 🧾 The Admin | I didn't exclude anyone. I included five people.

Your friends decide whether your crush has a chance. Your opinion is just a suggestion.
+ 🧑‍⚖️ The Friend Panel | We'll need to see their shoes.
- 💘 Your Heart | Hello? I work here?
+ 📋 The Vote | It's 3 to 1. You're the 1.
- 👟 The Crush's Shoes | I'm under so much pressure.

Someone who's never been embarrassed has no personality yet.
+ 🤦 This Entire App | We couldn't agree more.
- 😎 Someone Who's Never Been Embarrassed | Hi. What's the bit where people laugh?
+ 🍌 A Banana Peel | I build character.
- 🚪 A Push Door You Pulled | I'd rather not be involved again.

If you rehearse an argument in the shower, you deserve to win it.
+ 🚿 The Shower | They were BRILLIANT in here.
- 😶 You, In The Real Argument | Well... you're... also... that.
+ 🧴 The Shampoo Bottle | I played the enemy. I was destroyed.
- 💧 The Water Bill | Please settle it faster.

You're not "bad at texting". You're bad at texting ME.
+ 🔥 This Take | I said what I said.
- 📵 The Bad Texter | I saw this three days ago. Sorry. Hi.
+ 🟢 Their "Online" Dot | I've been on since breakfast.
- ✉️ A Pigeon With A Letter | You people have no idea how good you've got it.
`;

export const HOT_TAKES = RAW.trim().split(/\n\n+/).map((block) => {
  const [text, ...rest] = block.split('\n');
  const regulars = rest.map((line) => {
    const [, side, emoji, name, says] = line.match(/^([+-]) (\S+) (.+?) \| (.+)$/);
    return { emoji, name, says, vote: side === '+' ? 'agree' : 'disagree' };
  });
  return { text, regulars };
});

// The day changes at midnight in India, where most people on TIMU are.
export const takeDay = (now = Date.now()) => new Date(now + 5.5 * 3600e3).toISOString().slice(0, 10);
const START = Date.UTC(2026, 11, 28) / 864e5;
/** Everyone gets the same take, in order, and the list starts again when it runs out. */
export function takeFor(day) {
  const n = Date.parse(`${day}T00:00:00Z`) / 864e5 - START;
  return HOT_TAKES[((n % HOT_TAKES.length) + HOT_TAKES.length) % HOT_TAKES.length];
}
