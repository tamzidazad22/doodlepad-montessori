# Everroot Academy — Product Demo & Pre-Pilot Meeting Transcript

- **Date**: 2026-12-03
- **Duration**: 40:15
- **Attendees**: Tamzid Azad (Doodlepad), Caitlin (Everroot Academy / Speaker 2)
- **Context**: Everroot Academy pre-pilot walkthrough, scope definition, whiteboard & video call review, and testing criteria.

---

## Executive Summary & Action Items

### 1. Key Dates & Milestones
- **Dec 7, 2026**: Tamzid to email Caitlin her credentials (both **Operator** and **Teacher** roles), step-by-step task instructions manual, and 1-pager pilot agreement.
- **Dec 8, 2026**: Everroot Middle of the Year (MOI) diagnostic assessments (no live platform testing this day).
- **Dec 9 – Dec 17, 2026**: Live pre-pilot testing period with Caitlin’s 6th–8th grade combined class (12 students, 8 families).
- **January 2027**: Target full rollout for Spring semester based on feedback from the Dec 9–17 pre-pilot.

### 2. Confirmed Pre-Pilot Scope ("Crawl Phase")
- **IN SCOPE**:
  - **Whiteboard**: Collaborative class canvas, individual slates, teacher lock/freeze controls, mobile screen optimization.
  - **Video Calling**: Native embedded video or Google Meet fallback link.
  - **Learning Studios**: Weekly themes, skills alignment, lesson management, and gradebook sync.
  - **Communication**: Rich announcements (link/video previews, templates), newsletters, basic family messaging.
  - **User Management**: 4 account roles (Operator, Teacher, Family/Parent, Student code login).
- **OUT OF SCOPE**:
  - Staff management & payroll timesheets.
  - Tuition billing & payment processing.

### 3. Critical Requirements & Insights from Caitlin
- **Video Call Security (Must-Haves)**:
  - Teacher must join first (students cannot enter unsupervised).
  - Teacher ending the call must end the session for all students.
  - Google Meet fallback link is 100% acceptable to families if native video needs more baking.
- **Curriculum & Theme Structure**:
  - Caitlin's mental model: `Theme/Topic -> Scope & Sequence Skills -> Project/Lessons -> Gradebook Evidence`.
  - Having separate "Curriculum" and "Weekly Theme" tabs feels redundant; prefers consolidating theme + skills + lessons.
- **Parent Consent / Compliance**:
  - Caitlin will provide standard consent/waiver language covering student data privacy & COPPA.
  - First-time student/parent login flow should display this waiver with an "I Agree" gate.
- **Accessibility**:
  - Caitlin's top UX evaluation criteria is accessibility for learners needing accommodations.

---

## Full Meeting Transcript

**Tamzid Azad** [0:15]  
Hello, Caitlin. Hello. How are you?

**Speaker 2** [0:19]  
Good. it's been a crazy couple of days but

**Speaker 3** [0:23]  
is it like

**Tamzid Azad** [0:24]  
like busy wrap-up

**Speaker 2** [0:26]  
yeah i mean just holiday season you know we've got a stock drive and a winter party and i got to deliver food later for a friend who's got family in the er you know Holiday season is setting in. So, how are you?

**Tamzid Azad** [0:41]  
Good, good. Just, you know, I had a couple days of flu, so recovering. And I promised to myself that I'm going to take a flu shot.

**Tamzid Azad** [0:51]  
It's just every time it happens, I'm like, oh, why didn't I do it?

**Speaker 2** [0:55]  
So you don't, you're not a flu shot regular?

**Tamzid Azad** [0:58]  
I'm not. I should be. I'm not either.

**Speaker 2** [1:01]  
But it had also bitten me before.

**Tamzid Azad** [1:03]  
Yeah, but my wife is, she's, I think she has asthma. It helps her. And

**Tamzid Azad** [1:12]  
yeah, I keep debating until it takes like three, four days off my schedule.

**Speaker 4** [1:19]  
You know, it's a struggle. It is a struggle.

**Tamzid Azad** [1:23]  
Yeah, but there's been interesting progress on the product side. I wanted to update you on what's going on. I don't think we're there yet to have you on board and start testing. That's okay. But I think we can still aim for the seventh or eighth we said we said the eighth I think

**Tamzid Azad** [1:45]  
So from eighth onwards

**Tamzid Azad** [1:47]  
We can set you set your profile up and you can test yourself

**Tamzid Azad** [1:52]  
Something that I want to show so I want to go through a few changes that we've made some exciting new updates

**Tamzid Azad** [1:59]  
But I want to start by showing you the buffet

**Tamzid Azad** [2:04]  
So the reason I say buffet is because

**Tamzid Azad** [2:08]  
we had a challenge of you know making it so I know we talked about customization right how important it is for Schools to feel that it's exactly built for them. And then for that, Oops

**Tamzid Azad** [2:28]  
there's a lot of there's been a lot of architectural changes

**Tamzid Azad** [2:32]  
that allows us now to basically play with the toggles

**Tamzid Azad** [2:37]  
so it's a lot of small lego pieces

**Tamzid Azad** [2:42]  
that could be turned on or off

**Tamzid Azad** [2:45]  
to make it really for example weekly themes i know is a is an important piece for you

**Tamzid Azad** [2:53]  
so but it may not be the Like important for or may not be the same way of operating for other

**Speaker 4** [2:58]  
schools.

**Tamzid Azad** [3:00]  
So turning that on or off, there's a ton of stuff which may feel like an cognitive overload. So just picking exactly what you need

**Tamzid Azad** [3:13]  
is what we've built right now. So this is more of an admin management

**Tamzid Azad** [3:19]  
and You know, I think I shared our pricing model too. So the pricing model doesn't have anything to do with the modules. It's a flat, like if you want everything, you get everything. If you just want a few things, it doesn't impact the pricing. So just wanted to give you that idea that this is how the architecture is built. Built

**Tamzid Azad** [3:40]  
And I can show you some of the

**Tamzid Azad** [3:43]  
Features we talked about. And also, I think the objective of the call today, Caitlin, I was coming in with an expectation that we can set up, set some, like maybe we workshop it, but set some clear success criteria for your testing. So when you go into test, maybe these are the eight, ten unmissable things

**Tamzid Azad** [4:04]  
that has to succeed for you to consider. To proceed with an actual live use. So we'll get to that. I just want to, I'm excited about giving you some updates on the features we talked about About

**Tamzid Azad** [4:25]  
Okay, whiteboard has

**Tamzid Azad** [4:28]  
pretty much everything that you can do on Miro

**Tamzid Azad** [4:32]  
if you've used Miro before

**Tamzid Azad** [4:35]  
So it has individual slates where you have your teacher board

**Tamzid Azad** [4:41]  
and

**Tamzid Azad** [4:44]  
It can have many things, but basically you have your own view and you can also see others' view by going into grid view or split screen, right?

**Tamzid Azad** [4:55]  
But there's a second option right now, which is collaborative canvas, which is the live board. So everybody can be on it. You can allow students to draw as well. So, just like what you're doing right now, so it shows your icon, your name. And somebody else can also start typing there. So, I just log in as a student

**Tamzid Azad** [5:19]  
on my phone. Phone is also another update I want to share with you. So it's now mobile screen optimized. So if someone wants to join from a laptop, they'll get a more detailed view. But if they're in the car, they get a smaller mobile view too. Great. Okay, let me go to the shared canvas. And you see that Chloe has started drawing something

**Tamzid Azad** [5:48]  
So

**Tamzid Azad** [5:50]  
and then you can maybe like switch between like you can stop them from drawing

**Tamzid Azad** [5:56]  
and just freeze it to just yourself

**Tamzid Azad** [6:00]  
for the time and then also allow once you're done explaining something then you can allow them to draw and you can create like different sections for them

**Tamzid Azad** [6:10]  
With some boundary, some objects, for example, this one. So, this could be Chloe's box, for example. So, and this is real time. Like, I'm looking at, I don't know if you can see, but my screen here, I can see the teacher. That's my icon there.

**Speaker 5** [6:29]  
Awesome. Awesome. Yeah.

**Speaker 5** [6:32]  
Great.

**Tamzid Azad** [6:34]  
Okay, so that's an interesting update. It still needs a bit of a cleanup because I think the UX could be better

**Tamzid Azad** [6:41]  
and we have the functional capabilities. It's just how do we present it so that it's very, very intuitive

**Tamzid Azad** [6:50]  
There's still a bit of a work left there. I know we talked about video calls. Video calls, we're taking the ambitious route. Like there's an option, there's an easy way out where we could ask you to have your Google Meet, embed the link, and then that would launch like a call

**Tamzid Azad** [7:12]  
But that's easy. We're building our own embedded video call feature. And I think we can still make it by the seventh. If we can't, I'll come clean. I'll tell you

**Tamzid Azad** [7:25]  
there's a few challenges technologically

**Tamzid Azad** [7:29]  
It may be

**Tamzid Azad** [7:32]  
there might be some issues with the dexterity of it. Like you might have some lag issues, but it's possible. So we're working on a roadmap

**Tamzid Azad** [7:40]  
that is being implemented as we speak. So that's still in the works.

**Speaker 2** [7:45]  
Okay. I would say with that, for me to be able to pilot it. I'm sure these are things that you're already thinking about, but with student security in mind, just making sure that I have to join first and students are not left unsupervised. Or if I end the call, it ends the call for everybody, like those little security features I had to look for

**Speaker 2** [8:06]  
and preset in Google Meet. And so I just want to name that as something I'm going to look for

**Speaker 6** [8:12]  
before I try to pilot that. Makes sense.

**Speaker 4** [8:14]  
Makes sense. Okay

**Tamzid Azad** [8:17]  
and And as a fallback, if we have to still make use of Google Meet in conjunction, is that acceptable for you?

**Speaker 2** [8:27]  
Yeah, yeah, I would say that's. Perfectly fine. My families also are on board with us trying to find different platforms. And so let's say we get in, we try it, and it doesn't work. Then my families will be like, great, it's still progress, you know, and that's, I think we're, I'm, I am

**Speaker 6** [8:44]  
that same mindset. Yeah, I love the mindset.

**Tamzid Azad** [8:47]  
Okay, Okay. all right, so few more changes. This may not be. something of interest to you but in the communication section

**Tamzid Azad** [8:59]  
we had a very bare bone

**Tamzid Azad** [9:01]  
messaging feature but there weren't like any options to like you know add like a thumbs up to the message

**Tamzid Azad** [9:08]  
use a template for Like you can add so for example I can say hello

**Tamzid Azad** [9:16]  
and welcome and add that as a template

**Tamzid Azad** [9:21]  
for later use like sometimes it's just the same message that you send to all families

**Tamzid Azad** [9:26]  
when they're on board for example

**Tamzid Azad** [9:28]  
And so there's that feature right now. There's a few like messaging basics

**Tamzid Azad** [9:34]  
on the announcement side, and this is something new. I think I showed you like an open field, but there weren't any, for example, video embedding feature.

**Tamzid Azad** [9:48]  
Embed videos and it it shows up as a preview. Let me just let me get my um I wanna

**Tamzid Azad** [9:54]  
get a get a URL from my

**Tamzid Azad** [9:58]  
YouTube channel find like a kid's rhymes

**Tamzid Azad** [10:06]  
wheels on the bus

**Tamzid Azad** [10:12]  
Okay, and I am back

**Tamzid Azad** [10:24]  
So basically if you paste that link and go to the parent preview

**Tamzid Azad** [10:30]  
Preview and you come back to editing like

**Tamzid Azad** [10:35]  
please

**Tamzid Azad** [10:37]  
watch this

**Speaker 4** [10:39]  
video on Thursday's So

**Tamzid Azad** [10:46]  
it's a lot more

**Tamzid Azad** [10:49]  
I would say mature in terms of editing and putting in components. And it's not just YouTube links, any link that you paste here will preview of the page. And you can choose to delete the preview and just keep it as a link. So it's more flexible announcement basically and once you type something like you can also save that as a template use that template later

**Tamzid Azad** [11:15]  
and

**Tamzid Azad** [11:21]  
You can choose which group of people

**Tamzid Azad** [11:25]  
that you want to send this to announcement to

**Tamzid Azad** [11:29]  
and I think so I'm trying to bring in like a people level like individual level customization

**Tamzid Azad** [11:37]  
it may be too much but it's something that's next right now you can just see the cohorts the classes that are created

**Tamzid Azad** [11:46]  
Um

**Tamzid Azad** [11:48]  
And something else too, like we talked about newsletters briefly, but newsletters also have rich text capabilities. So similar to the announcement, you can embed links, videos, etc. So I know we talked about the class and studio as the first priority. But there's also like you get all of it basically. If you choose to take keep these sections, if you choose to not have that on your portal, we can just remove that.

**Speaker 2** [12:16]  
Okay, I will say the messaging is something that my parents have asked for quite a bit, like a more intuitive

**Speaker 6** [12:22]  
messaging capability. Okay, it is a

**Tamzid Azad** [12:25]  
it is basic right now, to be honest. I think

**Tamzid Azad** [12:30]  
there could be

**Tamzid Azad** [12:32]  
So the world of messaging apps is so vast, I haven't really gone deep before knowing exactly what's needed. So

**Tamzid Azad** [12:43]  
but the good thing is the messaging features are very standard. So once we know what to build, we can do it very quickly.

**Speaker 5** [12:50]  
Awesome, awesome, awesome.

**Tamzid Azad** [12:53]  
Um so So Learning Studios has a lot of things like we've simplified the weekly theme section. You would have seen like a more detailed version, but this is just you set a theme for the week that is selected here. And if you go to the next week, you

**Tamzid Azad** [13:17]  
Basically, copy last week or add a new theme. And then, when you go to gradebook and you're trying to evaluate your students, then you can

**Tamzid Azad** [13:30]  
sync the skills

**Tamzid Azad** [13:34]  
from different places. So, this is a work in progress. Could define a curriculum and the skills are taken from curriculum. You can define your weekly themes and add skills there and skills come from that source. Or

**Tamzid Azad** [13:51]  
if you want to just build it from scratch, you can keep adding skills here one by one.

**Speaker 2** [13:57]  
Okay. Would that be through

**Speaker 2** [13:59]  
A website, an HTML, a spreadsheet?

**Tamzid Azad** [14:03]  
This is the just adding here would be just through this webs this this page. Okay. So reading comprehension

**Tamzid Azad** [14:18]  
I guess yeah, so that's that's

**Tamzid Azad** [14:21]  
added as a skill

**Speaker 2** [14:22]  
but with the syncing the syncing capability

**Speaker 6** [14:25]  
oh what would i use to sync it with

**Tamzid Azad** [14:28]  
it's so it's going to be

**Tamzid Azad** [14:30]  
um think of it as more of an import uh from so the curriculum right now has two options you can add a curriculum by browsing our catalog so we have right now But you can have a custom one and it gives you a clean blank slate and you can start adding subjects and then under subjects you can add start adding topics.

**Tamzid Azad** [14:57]  
The syncing would bring in these topics

**Speaker 3** [15:01]  
as your skills

**Tamzid Azad** [15:03]  
So that's what that's option one. In the weekly theme

**Tamzid Azad** [15:09]  
Weekly theme we don't have a skills section but we can add like a skills section here

**Tamzid Azad** [15:17]  
It's kept simple because to be honest with you I don't really like I would love to understand more

**Speaker 3** [15:23]  
how operationally these themes are maintained

**Tamzid Azad** [15:27]  
And then I think I can see what UX may be best here in terms of skills. So in terms of topic, it feels like it's a topic

**Tamzid Azad** [15:37]  
that you want to

**Tamzid Azad** [15:40]  
make all the learning and activities should be going around this theme. Correct.

**Tamzid Azad** [15:48]  
But in terms of skills, how do you break that topic down into specific skills? If you could talk about that a bit, then I can see how I can incorporate this here.

**Speaker 2** [16:00]  
Yeah, absolutely. This is something that we're building as we go. So we have the whole year's topics kind of outlined, which occasionally they shift. But once we have that topic decided

**Speaker 2** [16:10]  
Then we look at our scope and sequence for skills for that grade level or that grade band. So for example, with my sixth through eighth graders this week, I actually took

**Speaker 6** [16:22]  
their mastery skills and sorted by which skills over this last semester.

**Speaker 2** [16:25]  
Are we still at like a two level?

**Speaker 6** [16:28]  
and identifying specific evidence

**Speaker 2** [16:29]  
for claims. So we did like a dragon court case today where a dragon had taken way too much water from a farmer's resources and we had to decide if he was guilty or innocent and source evidence. And so I embed the skills into the topic and this week specifically

**Speaker 6** [16:45]  
is Related to this one, we read articles

**Speaker 2** [16:48]  
from Brazil's Rio de Janeiro Olympics about people being kicked out of the favelas so that they could build the Olympic centers, right? So we read a pro argument, a con argument, they had to identify the evidence, and then they had to apply it.

**Speaker 6** [17:02]  
And that also went into the judicial system was our social studies

**Speaker 6** [17:07]  
skill this week, understanding

**Speaker 2** [17:09]  
the different aspects of a courtroom, how that goes into the legislative branch and the executive branch.

**Speaker 6** [17:13]  
So it all kind of woven together

**Speaker 2** [17:15]  
as like this project. So each week we design a project based on the topic. But that executes the skills for that week. So, as we're going through that project, I can sort or I can rate the kids on those skills embedded in that topic. Our math and science related to this topic this week, we're working on coordinate planes and proportionality, which is why we're doing the sock drive

**Speaker 6** [17:39]  
in relation to

**Speaker 2** [17:41]  
You know, displaced people

**Speaker 6** [17:43]  
and resources, and who gets to decide who gets what resources?

**Speaker 2** [17:46]  
And so, every skill we kind of design in projects related to that topic that uses the skills that we're targeting.

**Tamzid Azad** [17:53]  
Okay, okay, and like the way you're seeing this is laid out right now. Would you be looking for a separate place to define the skills for that

**Speaker 3** [18:07]  
corresponding theme? I think

**Speaker 2** [18:13]  
the way I do it right now, this would be helpful. If the skills were listed under the theme, that would be helpful. The way that it manifests on my side right now is I have like our scope and sequence curriculum. Where I have the topic of the week is on the left. Well, sorry, you're seeing me backwards. Topic of the week is on the left, and then I have ELA, science, social studies, all that. And so I lay out day by day

**Speaker 2** [18:36]  
each skill and what we're doing each day. And that would be like kind of in the curriculum I would picture. And then I have my grade book set up the same way that you do, where Once it manifests, I go in and I put the evidence from that week, and I'll link the lesson that we taught that week in the gradebook so that I can see exactly what we were doing if I need to. But holistically, every single week, it would be useful for me if

**Speaker 6** [19:03]  
By weekly theme, the skills were also listed. I think that would be really helpful because that's how I start my planning process: I look at the topic, I look at the skills, and then I design the project from there. Right. And

**Tamzid Azad** [19:16]  
so I understand themes, I understand skills.

**Speaker 3** [19:20]  
How would lessons

**Tamzid Azad** [19:22]  
be related to these two? Classification. So, themes, is it themes, lessons, skill, or lessons or skills are like side by side?

**Speaker 2** [19:33]  
I would say it's theme, skills, and then I build the lesson from there.

**Tamzid Azad** [19:38]  
Okay, okay. And there's basically, I think, some duplication between curriculum and theme. Would you be

**Tamzid Azad** [19:49]  
looking to see them consolidated

**Tamzid Azad** [19:52]  
into one place or

**Tamzid Azad** [19:55]  
keep them separate? Separate

**Speaker 2** [19:58]  
Actually, yes, that would make sense. Because honestly, if they were separate, it might be a little bit redundant.

**Tamzid Azad** [20:06]  
Yes, and we can turn it off. We can turn one of them off and make the features of that one available in the other. And then in that case, would you prefer to keep weekly theme and

**Tamzid Azad** [20:22]  
not keep curriculum tab here?

**Speaker 2** [20:25]  
I think the

**Speaker 2** [20:27]  
currently

**Speaker 2** [20:29]  
Is weekly theme something that is only administrative view or is that also family view?

**Tamzid Azad** [20:34]  
It's currently teacher and admin view. Okay. We can make it a parent view too.

**Speaker 2** [20:41]  
Well, because the way that I share it with parents is through our newsletters. Like here are the themes that we're investigating this month. And so and I think that is enough.

**Speaker 6** [20:48]  
I mean, I have some parents that are very involved

**Speaker 2** [20:51]  
And they, even at the very involved level, they will only ever look at the newsletter and the gradebook. And so I think from an admin teacher perspective, it would be more useful just embedded into the

**Tamzid Azad** [21:03]  
curriculum. Okay. And actually, that raises a good question. Do you need for testing? Should I set up like multiple teacher accounts or is it just going to be you

**Speaker 3** [21:16]  
for the testing? Testing

**Speaker 6** [21:22]  
I would say for the testing, let's just do me, but whenever we

**Speaker 2** [21:26]  
Move into the next phase where I'm like, okay, let's try and do this with all the classes. Absolutely, we'll add in my teacher for the three to five. So my test will be with the sixth or eight kids.

**Tamzid Azad** [21:36]  
Got it. Got it. And it's the same age group class, as in like same grade level.

**Speaker 2** [21:44]  
Yeah, I mean, it's yeah, we do a sixth through eight combined group, but really this year I only have six and seventh grade.

**Speaker 6** [21:50]  
And so I'm teaching to a seventh grade level scaffolding down

**Speaker 2** [21:54]  
for my sixth graders. So yeah, treat it as one grade band. Okay.

**Tamzid Azad** [22:00]  
Makes sense. And yeah, I think I can create like for you, I can create two separate accounts. So you have an operator account, and you also have a teacher account. Oh, great. You can go through each of them. So just very quickly, too, like on the student side

**Tamzid Azad** [22:17]  
Student login

**Tamzid Azad** [22:20]  
there's so there's four account types when we look at things so there's operator teacher families and because families have their billing and tuition management too

**Tamzid Azad** [22:33]  
And students. So for students, it's a login through code.

**Speaker 3** [22:38]  
So all they have to do is just to put in the code. And

**Tamzid Azad** [22:44]  
it's, like I said, for students, it's screen size optimized. But I haven't made the operator site screen size optimized because I was going with the assumption that you would always be on a laptop or a desktop. Makes sense. Yeah. Okay. Um

**Tamzid Azad** [23:02]  
okay. So if I just

**Tamzid Azad** [23:04]  
recap, we're not looking for the first phase, let's say.

**Speaker 3** [23:10]  
Let's define our crawl

**Tamzid Azad** [23:12]  
phase, right?

**Tamzid Azad** [23:14]  
We're not doing finance and staff management.

**Speaker 2** [23:19]  
No, I would say

**Speaker 2** [23:21]  
For me personally, that's lower priority.

**Tamzid Azad** [23:23]  
Okay. And so finance and staff management is not, it's out. Tuition enrollment, do we want to test that or not really? I

**Speaker 2** [23:33]  
would say not yet

**Tamzid Azad** [23:36]  
Okay, so it's I think we'll define we'll just keep the communication

**Tamzid Azad** [23:42]  
as messaging newsletter announcements

**Tamzid Azad** [23:45]  
and student curriculum management weekly theme management skill management and gradebook so everything basically that you see

**Tamzid Azad** [23:54]  
under this menu

**Tamzid Azad** [23:58]  
Whiteboard video call

**Tamzid Azad** [24:00]  
assignments is so there's a bit of a duplication too like in the sense that in this session when you schedule a session

**Tamzid Azad** [24:08]  
that

**Tamzid Azad** [24:10]  
allows your students to basically so this is like photo I took from my phone and then upload it

**Tamzid Azad** [24:18]  
So they have an option to just upload their work within that session instance, but there's also an option to create like a separate assignment. And then that becomes maybe, let's say, the quarterly

**Tamzid Azad** [24:31]  
quiz

**Tamzid Azad** [24:33]  
So there's also assignment section which could be set up in a number of ways

**Tamzid Azad** [24:39]  
and how you take submission could be a lot of things Things. and then it could be a live quiz meaning it's open like you can mark it open and then people can take it but when you mark it close

**Tamzid Azad** [24:54]  
It's done taking submissions.

**Tamzid Azad** [24:59]  
And it could be a video record. So assignments is more like a formal submission. And then what you have under the session

**Tamzid Azad** [25:08]  
is the more collaborative, like the same-day kind of submissions

**Tamzid Azad** [25:14]  
Okay. Okay, so um

**Tamzid Azad** [25:19]  
so far what like the things we've discussed, was there anything major that got missed, Caitlin?

**Speaker 2** [25:32]  
I don't think so. The only thing that I wanted to name was that my teacher and I decided that December

**Speaker 2** [25:39]  
8th, we're actually going to do a middle of the year diagnostic assessment of our kids. And so I don't know if we will launch December 8th. I might wait until December 9th because we'll be working in our MOI exams. So they won't have like Traditional assignments that day, which is very rare. We only do it three times a year for one day. So it's we weren't going to administer it until the following week, but we have conferences next week. So we decided to go ahead and bump it forward.

**Speaker 2** [26:11]  
So it'll probably be December 9th.

**Tamzid Azad** [26:13]  
Yep, that's fine. And when does classes start again?

**Speaker 2** [26:17]  
Back in January.

**Tamzid Azad** [26:19]  
Okay, and so I'm just trying to get a sense of the timeline. I'm pretty sure there's going to be feedback, like once you do a test and you'll come with a few things that potentially could be enhanced or fixed. If we get like a couple weeks at least to work on those, we can ideally aim for January for the actual rollout

**Speaker 2** [26:40]  
Yeah, we can do December 9th through, let me look at this, through the 18th. No, I'm sorry, through the 17th. That would be one week. And so that would get us one, two, three, four. Five days of use. Use

**Tamzid Azad** [26:54]  
It could be enough. It's not a lot. I mean, it looks like a lot, but as a user

**Tamzid Azad** [27:04]  
Up to you. I recommend that you try to go as deep as possible. Try to break

**Tamzid Azad** [27:09]  
it as many information, as much information as possible, and really test its threshold. Yeah, I like that.

**Speaker 2** [27:17]  
Yeah, we can do that.

**Tamzid Azad** [27:20]  
So okay, so I think very roughly

**Tamzid Azad** [27:25]  
we can and when you start testing on 9th

**Tamzid Azad** [27:29]  
Would you like to schedule a time like I can I can be on call

**Tamzid Azad** [27:34]  
As you log in and help you through it, up to you. I don't want to take too much time from your calendar. I know

**Tamzid Azad** [27:42]  
it's a busy wrap-up.

**Speaker 2** [27:44]  
That's okay. Let's do that. Let's, especially because

**Speaker 6** [27:50]  
Yeah, because I have so many things going on. This is definitely go more smoothly if I'm like explicitly told how to.

**Tamzid Azad** [27:55]  
The other thing is I can send you like a step

**Speaker 6** [27:57]  
instructions manual. Ah, yes, a task analysis.

**Speaker 2** [28:01]  
Yes, that'd be very helpful.

**Tamzid Azad** [28:03]  
Then, then I can leave my number there and. I can on standby. If you need me to come on a call, I can come on a call.

**Speaker 2** [28:11]  
Yeah, let's do that because what I'll probably do, I picture using

**Speaker 2** [28:16]  
December 7th to probably get in there, get everything set up, make sure that. I can be a little bit fluent. December 8th, a little bit more of that work while they're testing probably. And then December 9th, getting them in and introducing it to learners. Learners

**Speaker 2** [28:35]  
and And yeah. Trying to

**Speaker 2** [28:39]  
see how smooth it goes. Great. Okay. So as far as getting into the platform

**Speaker 6** [28:46]  
as operator and teacher, Teacher

**Speaker 6** [28:49]  
what is the timeline for getting me those accounts?

**Tamzid Azad** [28:53]  
I can email them to you on 7th. Okay.

**Tamzid Azad** [28:57]  
Yeah, I can send you like the both instructions and your account details on the seventh

**Tamzid Azad** [29:04]  
and then you can be ready for the eighth or ninth whenever you want to.

**Speaker 2** [29:08]  
Okay, because then I will have to set up student accounts, correct on the seventh

**Tamzid Azad** [29:13]  
Yeah, so if you if you want, you can send me the and this is information which is sensitive, right? So you can also send me the information, I can set them up. Or you could give me like dummy information. I could also use them to set the profiles up

**Speaker 2** [29:30]  
Okay, because that's the other piece that I thought of a couple of days ago is I probably need to draft a consent from guardians to use the platform because since we aren't a Google for Education

**Speaker 2** [29:40]  
school, I still am having to get consents for every single little platform. I only have a limited ability to admit new platforms to student data. So I will. Get that drafted to parents.

**Tamzid Azad** [29:54]  
If it's easier, Clayton, I'm just thinking of it, like brainstorming right now. So if it's easier to take that consent when they try to log in, like I can, you can give me the copy of the consent. I can set that up as a I agree

**Speaker 2** [30:08]  
page. That's possible. If I could have guardians present, because that's basically what we did when we started the year was I made sure guardians were present the first day of class

**Speaker 2** [30:19]  
and we kind of walked through all the platforms together with the guardians present so that they could see everything that was going on and give consent.

**Tamzid Azad** [30:27]  
That is not a good idea. If you can pass me like even like in bullets what that consent should cover

**Tamzid Azad** [30:34]  
I can make it elaborate and then make it a part of the flow

**Speaker 6** [30:40]  
Okay, so it'll just be built into their login

**Tamzid Azad** [30:43]  
Yes, it's before they log in

**Tamzid Azad** [30:46]  
first time they load the screen, it's going to be there. From second time onwards, it's not going to be there.

**Speaker 2** [30:53]  
Okay, yeah. Let me send a message to parents probably tomorrow and make sure that they're good with that. And then can I follow up with you email to you tomorrow?

**Speaker 2** [31:05]  
Um

**Speaker 2** [31:09]  
Okay, I can do that. Great. Okay, so parent consent by the seventh or the 9th when they get logged in. And then creating, oh, yeah, you were going to speak to creating the student accounts, how I send those. If we do dummy or

**Speaker 2** [31:25]  
student account information, either way, you have to do the creation on your side, right?

**Speaker 6** [31:30]  
I cannot go in and create their account.

**Tamzid Azad** [31:32]  
You can, you can. Oh, I can't. Yeah, it's trying to help make it smoother. So when you come to

**Tamzid Azad** [31:38]  
people management here, so you have a student section. You can add a student from here.

**Speaker 6** [31:44]  
Oh, of course. Okay. Yes.

**Tamzid Azad** [31:48]  
And it may ask you to add the family first. Ah, yeah. Which is a question I wanted to ask you. Like, is adding a family man? Like, we have it required right now. You can't add a child here without the family existing in the

**Speaker 4** [32:01]  
system. System

**Speaker 2** [32:06]  
I, well, actually, as a Follow question. I prefer that only because if I have a gradebook in there and I would love for guardians to be able to have visibility into what the kids are doing, whether they turned in assignments, what their mastery is, all of that. And so I assume to have that, I need to have the family in there. Yes. Yes. And so I would say before I begin assessing kids, I would like the family to be present in the platform.

**Tamzid Azad** [32:31]  
Okay. Yeah, I can load the load load of the information too. So

**Tamzid Azad** [32:36]  
you can add them. So this is like student admissions is your people directory, right? So you have a families section. You can add a family or you can bulk import. Bulk import would have to have a specified format

**Tamzid Azad** [32:51]  
and then add family is just one by one. I guess for now we can do one by one like since You're not how many families are you planning to bring in within the test?

**Speaker 6** [32:59]  
We only have 12 right now.

**Tamzid Azad** [33:01]  
So, not a lot. Okay, so we can do that one by one.

**Speaker 2** [33:05]  
Actually, sorry, 12 students, 8 families, siblings. Yeah, sorry. Okay.

**Tamzid Azad** [33:10]  
Yep. And then

**Tamzid Azad** [33:14]  
once you add them. In the admin

**Tamzid Azad** [33:20]  
their profiles are created. Oops. So for example, this is like dummy data, but they have this family has

**Speaker 4** [33:30]  
a profile. Profile.

**Tamzid Azad** [33:33]  
You can manage their user permissions. You can change their password from here. Here. You can remove.

**Speaker 2** [33:43]  
Okay, and will they have to accept the invitation first before I can add the child?

**Tamzid Azad** [33:49]  
They don't. As long as they're on the system, you can add the child. They can log in after

**Tamzid Azad** [33:59]  
So that's the process.

**Tamzid Azad** [34:03]  
So either way, I can set you up as a user and you can put the information in

**Tamzid Azad** [34:08]  
in here, people management.

**Tamzid Azad** [34:14]  
When you add somebody on the platform, they automatically get an email

**Tamzid Azad** [34:21]  
saying you've been invited to join Everroot Academy

**Tamzid Azad** [34:26]  
as a parent. Click this link to log into your account. Great.

**Tamzid Azad** [34:32]  
That that goes on automatically. And like I said, so students don't need any of that. Students will just need that code, which is which I'm expecting either the parent or you would be able to share with the students.

**Speaker 6** [34:46]  
Yeah, in the past, I've just had them, they have a whole

**Speaker 2** [34:49]  
folder and they just write it down, or I send home printouts, but in this case, it'll probably just easier for them to write it. Yes. They have a place for that.

**Tamzid Azad** [34:58]  
Yeah, and also like you can, I don't know how helpful the QR code is, but basically when you're sharing your screen, somebody can just scan the code

**Speaker 4** [35:08]  
and go to their login. Okay.

**Tamzid Azad** [35:14]  
Okay, so I think we have a rough plan. What I want to do is, you know, I want to write down those acceptance criteria

**Speaker 3** [35:24]  
and then get your

**Tamzid Azad** [35:26]  
approval on them. How do we measure success of the testing? Let's call it Pre-pilot

**Tamzid Azad** [35:35]  
and then you can let me know if I'm missing something. For the most part, I have it. It's user management. It's making sure all four views: operator, teacher, parent, and Student all those views work. It's making sure that you're able to

**Tamzid Azad** [35:55]  
Set up weekly themes and skills associated with them, and there's a place to manage your lessons.

**Speaker 3** [36:02]  
And when you

**Tamzid Azad** [36:03]  
assess them in the gradebook, those skills could be pulled into the gradebook

**Tamzid Azad** [36:10]  
and also

**Tamzid Azad** [36:12]  
the video call. So we'll treat the video call as a wild card

**Tamzid Azad** [36:18]  
I'm ambitious, but it's like, you know, Google is a humongous company.

**Speaker 3** [36:26]  
They took like

**Tamzid Azad** [36:27]  
five, six years to build this. So

**Tamzid Azad** [36:30]  
even with all the support we get from the agents and, you know, to make it fast track, it's quite an ambition.

**Speaker 2** [36:39]  
yeah well we'll we'll test it yes um

**Tamzid Azad** [36:44]  
great um did i miss anything clayton

**Speaker 2** [36:47]  
i don't think so i think um

**Speaker 2** [36:51]  
user experience

**Speaker 2** [36:53]  
all views work themes and skills

**Speaker 6** [36:55]  
align lesson management

**Speaker 2** [36:57]  
is accessible assessment gets pulled into gradebook video call capabilities Abilities

**Speaker 2** [37:05]  
Under user experience, I'm probably going to look most at accessibility. Accessibility

**Speaker 6** [37:11]  
So if there are kiddos who can't

**Speaker 2** [37:14]  
access content. Right.

**Speaker 2** [37:22]  
I think this looks like a really great start. It matches my priorities.

**Tamzid Azad** [37:29]  
Sounds good. Okay. I'm glad. And I'm, you know, let me send you that email. And then I'll also mention that you're going to send me like a copy, a waiver

**Speaker 2** [37:40]  
copy. Yeah, I can send what I've used in the past. I guess, is there any other...

**Tamzid Azad** [37:48]  
I don't know. I have some default templates, but I just wanted to use something that works for you. Are you looking for something very elaborate, or is it mostly that will have your information? Information.

**Speaker 6** [38:01]  
I think mostly that has my information

**Speaker 2** [38:03]  
and that

**Speaker 2** [38:05]  
informs that gives parents a direct link to any policies and procedures that you guys have around data privacy and student use and coppa um

**Speaker 6** [38:14]  
compliance all of that because that's what you know at the end of the day with um

**Speaker 2** [38:19]  
liability

**Speaker 2** [38:21]  
I, you know, we can't prevent everything, but as long as parents are informed

**Speaker 6** [38:24]  
and I can say, hey, you're accepting this responsibility

**Speaker 6** [38:28]  
to contribute to the protection of your child, then we're good. And so putting the burden of intelligence

**Speaker 2** [38:34]  
equally on the parent as on me as an institution, understanding that, you know, I'm responsible for most of the protections, but that they are informed.

**Speaker 5** [38:44]  
And I think

**Speaker 6** [38:45]  
that's where I've defaulted in the past

**Speaker 2** [38:47]  
with things like photo consents and the use of Google Classroom and whiteboard chat, everything else.

**Tamzid Azad** [38:55]  
Okay. And I think I was missing an important piece. So

**Tamzid Azad** [39:00]  
I was keeping

**Tamzid Azad** [39:02]  
the contract between you and I

**Tamzid Azad** [39:05]  
For the pilot phase, but this since this is also this goes like we're also dealing with your data now in this testing phase, is it okay if I just send you like a one-pager to review?

**Speaker 2** [39:16]  
Just so there's yes, yeah, which I had um You know, I had considered, you know, whenever we first looked at, you know, I did a Check-In with myself to make sure I was good with that, but it probably would be good to put it on paper. Okay, I'll make

**Tamzid Azad** [39:30]  
part of the package that I'm going to send you. So just a heads up,

**Tamzid Azad** [39:35]  
I'm planning to drive to Ottawa. So for the next three, four hours, like give me some time. I should be able to send you that email tonight if that's not too late

**Speaker 6** [39:44]  
No, not at all. I've got

**Speaker 2** [39:46]  
I will be fully engaged

**Speaker 6** [39:47]  
between when I go to bed. Okay, perfect. Yeah, so I'll see you in the morning, probably. Awesome.

**Tamzid Azad** [39:52]  
Awesome. Okay. I'll send you that and then yeah, I'm looking forward to it.

**Speaker 2** [39:57]  
Yeah, thank you so much. This is very exciting for us.

**Speaker 6** [40:00]  
So I appreciate it. Thank you.

**Speaker 2** [40:03]  
Drive safe
