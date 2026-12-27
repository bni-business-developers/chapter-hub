-- 011: templates the cloud job (jobs/visitor-sync.mjs) queues into Approve & release. Wording copied from the
-- emails hello@ has been sending (BNI - VISITOR HOST ROLE/templates 01, 02, 03, 05). {{x}} = filled by the job.
insert into templates (key, name, subject, body_html, sends_when, updated_by) values
('welcome_visitor', 'Welcome – visitor', 'BNI Business Developers - We can''t wait to meet you', $h$
<p>Dear {{first}},</p>
<p>We are looking forward to meeting you on Wednesday, {{meeting_long}}.</p>
<p>In this email, you will find all the details you need to maximize the value of your experience.<br>
Firstly, please access the link below to reserve your seat and for your breakfast order:<br>
<a href="{{trybooking}}"><b>Confirm &amp; Place order here</b></a><br>
PLEASE NOTE – If your order has not been received by COB on Monday, your complimentary breakfast will revert to a non-meal &amp; non-drink event. There is a $45 event fee to be paid, via the link above or at the door on the day. This fee is payable even if your meal and drink order has not been received by the cut off time.</p>
<p>Secondly, please bring along business cards to assist with networking (if you have some).</p>
<p>Thirdly, below are some of the specifics in relation to the meeting.<br>
Please do not hesitate to reach out to me or to the person who invited you if there is any way we can help or if you have any questions.</p>
<p>Fourthly (wow), here is a short 1.5 minute video on what you can expect from the BNI meeting.</p>
<p><a href="https://www.youtube.com/watch?v=2ryHLKHD1c0">What to Expect at a BNI Meeting - Video</a></p>
<p>Here are the details:<br>Wednesday 6:45 AM for a 7:00 AM start.<br>
While it is not mandatory, we highly recommend attending at 6:45am for this invaluable opportunity to speak to members and get a head start on networking.</p>
<p>Location:<br>{{location_html}}</p>
<p>Things to do:<br>· Turn Up: arrive at or before 6:45 am to have time to meet other networkers and enjoy a coffee or hot beverage.</p>
<p>During Meeting:<br>· You will be given 20-30 seconds to introduce yourself. We would love to know:<br>· Your name<br>· Business name you represent<br>· Who invited you?</p>
<p>Who's in the room?<br>Have a look here at our valuable members and let me know who you would like me to introduce you to : <a href="https://bnime.com.au/vic---melbourne-east-%26-bendigo-bni-business-developers-%28ringwood%29/en-AU/memberlist?chapterName=18233&amp;regionIds=17832%24isChapterwebsite">BNI Business Developers</a><br>
Any questions or problems please feel free to reach out to either myself or the person who invited you.</p>
<p>Kind Regards,</p>
<p>Andrew Ottewill &amp; Jose Chavez<br>Visitor Host Team<br>BNI Business Developers</p>$h$,
 'Cloud job: a visitor registers for the next meeting (queued the week before)', 'Claude (build)'),
('welcome_sub', 'Welcome – sub', 'BNI Business Developers - We can''t wait to meet you', $h$
<p>Dear {{first}},</p>
<p>We are looking forward to meeting you on Wednesday, {{meeting_long}}.</p>
<p>In this email, you will find all the details you need to maximize the value of your experience.</p>
<p>Firstly, please access the link below to reserve your seat and for your breakfast order. When checking out, make sure to use the coupon code "SUB-BusDev" to successfully reserve your seat and breakfast order at no cost.</p>
<p><a href="{{trybooking}}"><b>Place order here</b></a></p>
<p>PLEASE NOTE - If your order has not been received by noon on Monday, your breakfast order will default to a Big Breakfast and a latte.</p>
<p>Secondly, please bring along business cards to assist with networking (if you have some).</p>
<p>Thirdly, below are some of the specifics in relation to the meeting.<br>
Please do not hesitate to reach out to me or to the person who invited you if there is any way we can help or if you have any questions.</p>
<p>Here are the details:<br>Wednesday 6:45 AM for a 7:00 AM start.<br>
While it is not mandatory, we highly recommend attending at 6:45am for this invaluable opportunity to speak to members and get a head start on networking.</p>
<p>Location:<br>{{location_html}}</p>
<p>Who's in the room?<br>Have a look here at our valuable members and let me know who you would like me to introduce you to : <a href="https://bnime.com.au/vic---melbourne-east-%26-bendigo-bni-business-developers-%28ringwood%29/en-AU/memberlist?chapterName=18233&amp;regionIds=17832%24isChapterwebsite">BNI Business Developers</a><br>
Any questions or problems please feel free to reach out to either myself or the person who invited you.</p>
<p>Kind Regards,</p>
<p>Andrew Ottewill &amp; Jose Chavez<br>Visitor Host Team<br>BNI Business Developers</p>$h$,
 'Cloud job: a sub registers for the next meeting (queued the week before)', 'Claude (build)'),
('booking_reminder', 'Booking reminder', 'Re: BNI Business Developers - We can''t wait to meet you', $h$
<p>Hi {{first}},</p>
<p>We look forward to seeing you on Wednesday, {{meeting_long}}.</p>
<p>To confirm your visit on Wednesday, we need you to complete the try booking link in the previous email sent. I've brought it forward below.</p>
<p><b>Firstly</b>, please access the link below to reserve your seat and for your breakfast order:<br>
<a href="{{trybooking}}"><b>Confirm &amp; Place order here</b></a></p>
<p>We will need this completed by {{cutoff}}.</p>
<p>Regards,</p>
<p>Andrew Ottewill &amp; Jose Chavez<br>Visitor Host Team</p><p>BNI Business Developers</p>$h$,
 'Cloud job: Friday and Monday, for anyone welcomed but not booked on TryBooking', 'Claude (build)'),
('day_before', 'Day-before reminder', 'Tomorrow''s the day, {{first}}! ☕ Your BNI breakfast details', $h$
<p>Hi {{first}},</p>
<p>We're all set for tomorrow and we can't wait to see you! Your seat and breakfast are booked, so all you need to do is turn up.</p>
<p><b>Here's everything you need:</b></p>
<ul><li><b>When:</b> Wednesday {{meeting_long}}. Doors open at 6:45am, and we start at 7:00am sharp.</li>
<li><b>Where:</b> {{location_line}}</li>
<li><b>Map:</b> <a href="{{maps}}">Get directions</a></li>
<li><b>Bring:</b> a stack of business cards if you have them.</li></ul>
<p><b>What to expect:</b><br>Come at 6:45am if you can. It's the best part of the morning: grab a coffee and meet a few members before we kick off. During the meeting you'll get 20–30 seconds to introduce yourself, so have three things ready:</p>
<ul><li>Your name</li><li>Your business</li><li>{{intro_line}}</li></ul>
{{sub_line}}
<p>If anything changes or you're running late, just reply to this email.</p>
<p>See you bright and early!</p>
<p>Jose Chavez<br>Visitor Host Team<br>BNI Business Developers</p>$h$,
 'Cloud job: Tuesday, for everyone booked for tomorrow', 'Claude (build)')
on conflict (key) do nothing;
