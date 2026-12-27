-- 013 (Jose 27/12/2026): breakfast is a BUFFET – no meal choice, no "revert to non-meal", no default Big Breakfast.
-- Booking = seat + coffee order. Late registrations (after the Monday cut-off) get welcome_late: no booking needed,
-- give your coffee order at the registration table when you sign in. The "What to expect" video and the members
-- list are settings (site_links) so they can point at the chapter website once it's built.
create table if not exists site_links (key text primary key, label text not null, url text not null, updated_by text, updated_at timestamptz default now());
alter table site_links enable row level security;
revoke all on site_links from anon;
grant select, update on site_links to authenticated;
grant select, insert, update, delete on site_links to service_role;
drop policy if exists coord_read on site_links; drop policy if exists owner_update on site_links;
create policy coord_read on site_links for select to authenticated using (private.is_coordinator());
create policy owner_update on site_links for update to authenticated using (private.is_owner()) with check (private.is_owner());
insert into site_links (key, label, url, updated_by) values
 ('what_to_expect', '“What to expect” video', 'https://www.youtube.com/watch?v=2ryHLKHD1c0', 'Claude (build)'),
 ('members_directory', 'Our members', 'https://bnime.com.au/vic---melbourne-east-%26-bendigo-bni-business-developers-%28ringwood%29/en-AU/memberlist?chapterName=18233&regionIds=17832%24isChapterwebsite', 'Claude (build)')
on conflict (key) do nothing;

update templates set updated_by = 'Claude (Jose 27/12: buffet)', updated_at = now(), body_html = $h$
<p>Dear {{first}},</p>
<p>We are looking forward to meeting you on Wednesday, {{meeting_long}}.</p>
<p>In this email, you will find all the details you need to maximise the value of your experience.</p>
<p>Firstly, please use the link below to reserve your seat and place your coffee order:<br>
<a href="{{trybooking}}"><b>Confirm &amp; book here</b></a><br>
Breakfast is a buffet, so there's nothing to choose – just let us know your coffee. Please book by COB Monday. There is a $45 event fee, payable via the link above or at the door on the day.</p>
<p>Secondly, please bring along business cards to assist with networking (if you have some).</p>
<p>Thirdly, below are some of the specifics in relation to the meeting.<br>
Please do not hesitate to reach out to me or to the person who invited you if there is any way we can help or if you have any questions.</p>
<p>Fourthly (wow), here is a short video on what you can expect from the BNI meeting.</p>
<p><a href="{{what_to_expect}}">What to Expect at a BNI Meeting - Video</a></p>
<p>Here are the details:<br>Wednesday 6:45 AM for a 7:00 AM start.<br>
While it is not mandatory, we highly recommend attending at 6:45am for this invaluable opportunity to speak to members and get a head start on networking.</p>
<p>Location:<br>{{location_html}}</p>
<p>Things to do:<br>· Turn Up: arrive at or before 6:45 am to have time to meet other networkers and enjoy a coffee or hot beverage.</p>
<p>During Meeting:<br>· You will be given 20-30 seconds to introduce yourself. We would love to know:<br>· Your name<br>· Business name you represent<br>· Who invited you?</p>
<p>Who's in the room?<br>Have a look here at our valuable members and let me know who you would like me to introduce you to: <a href="{{members_directory}}">BNI Business Developers members</a><br>
Any questions or problems please feel free to reach out to either myself or the person who invited you.</p>
<p>Kind Regards,</p>
<p>Andrew Ottewill &amp; Jose Chavez<br>Visitor Host Team<br>BNI Business Developers</p>$h$ where key = 'welcome_visitor';

update templates set updated_by = 'Claude (Jose 27/12: buffet)', updated_at = now(), body_html = $h$
<p>Dear {{first}},</p>
<p>We are looking forward to meeting you on Wednesday, {{meeting_long}}.</p>
<p>In this email, you will find all the details you need to maximise the value of your experience.</p>
<p>Firstly, please use the link below to reserve your seat and place your coffee order. When checking out, make sure to use the coupon code "SUB-BusDev" so your seat and breakfast are at no cost.</p>
<p><a href="{{trybooking}}"><b>Book here</b></a></p>
<p>Breakfast is a buffet, so there's nothing to choose – just let us know your coffee. Please book by COB Monday.</p>
<p>Secondly, please bring along business cards to assist with networking (if you have some).</p>
<p>Thirdly, below are some of the specifics in relation to the meeting.<br>
Please do not hesitate to reach out to me or to the person who invited you if there is any way we can help or if you have any questions.</p>
<p>Here are the details:<br>Wednesday 6:45 AM for a 7:00 AM start.<br>
While it is not mandatory, we highly recommend attending at 6:45am for this invaluable opportunity to speak to members and get a head start on networking.</p>
<p>Location:<br>{{location_html}}</p>
<p>Who's in the room?<br>Have a look here at our valuable members and let me know who you would like me to introduce you to: <a href="{{members_directory}}">BNI Business Developers members</a><br>
Any questions or problems please feel free to reach out to either myself or the person who invited you.</p>
<p>Kind Regards,</p>
<p>Andrew Ottewill &amp; Jose Chavez<br>Visitor Host Team<br>BNI Business Developers</p>$h$ where key = 'welcome_sub';

update templates set updated_by = 'Claude (Jose 27/12: buffet)', updated_at = now(),
  body_html = replace(replace(body_html, 'to reserve your seat and for your breakfast order:', 'to reserve your seat and place your coffee order:'),
                      'complete the try booking link', 'complete the TryBooking link')
 where key in ('booking_reminder', 'booking_last_call');

insert into templates (key, name, subject, body_html, sends_when, updated_by) values
('welcome_late', 'Welcome – late registration', 'BNI Business Developers - We can''t wait to meet you', $h$
<p>Dear {{first}},</p>
<p>We are looking forward to meeting you on Wednesday, {{meeting_long}}.</p>
<p>Bookings for this week have closed, but you're still very welcome – there's no need to book. When you arrive, sign in at the registration table and give them your coffee order. Breakfast is a buffet, so there's nothing else to order.</p>
<p>{{fee_line}}</p>
<p>Please bring along business cards to assist with networking (if you have some).</p>
<p>Here are the details:<br>Wednesday 6:45 AM for a 7:00 AM start.<br>
While it is not mandatory, we highly recommend attending at 6:45am for this invaluable opportunity to speak to members and get a head start on networking.</p>
<p>Location:<br>{{location_html}}</p>
{{video_line}}
<p>Who's in the room?<br>Have a look here at our valuable members: <a href="{{members_directory}}">BNI Business Developers members</a><br>
Any questions or problems please feel free to reach out to either myself or the person who invited you.</p>
<p>Kind Regards,</p>
<p>Andrew Ottewill &amp; Jose Chavez<br>Visitor Host Team<br>BNI Business Developers</p>$h$,
 'Cloud job: someone registers after the Monday booking cut-off', 'Claude (Jose 27/12)')
on conflict (key) do nothing;
