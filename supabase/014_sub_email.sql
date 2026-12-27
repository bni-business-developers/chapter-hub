-- 014 (Jose 27/12/2026): the sub welcome has its own subject with the coupon code, and reminds the sub to get the
-- member's 45-second presentation and referral requests from the member they're standing in for.
update templates set updated_by = 'Claude (Jose 27/12: sub email)', updated_at = now(),
  subject = 'Subbing for {{inviter_first}} on Wednesday {{meeting_long}} – use code SUB-BusDev',
  body_html = $h$
<p>Dear {{first}},</p>
<p>Thank you for standing in for {{inviter_full}} at BNI Business Developers on Wednesday, {{meeting_long}}. We're looking forward to meeting you.</p>
<p><b>Before the meeting, please get from {{inviter_first}}:</b><br>
· their 45-second presentation, which you'll give on their behalf, and<br>
· any referral requests they'd like you to pass on to the room.</p>
<p>Please use the link below to reserve your seat and place your coffee order. When checking out, use the coupon code <b>SUB-BusDev</b> so your seat and breakfast are at no cost.</p>
<p><a href="{{trybooking}}"><b>Book here – use code SUB-BusDev</b></a></p>
<p>Breakfast is a buffet, so there's nothing to choose – just let us know your coffee. Please book by COB Monday.</p>
<p>Please bring along business cards to assist with networking (if you have some).</p>
<p>Here are the details:<br>Wednesday 6:45 AM for a 7:00 AM start.<br>
While it is not mandatory, we highly recommend attending at 6:45am for this invaluable opportunity to speak to members and get a head start on networking.</p>
<p>Location:<br>{{location_html}}</p>
<p>Who's in the room?<br>Have a look here at our valuable members and let me know who you would like me to introduce you to: <a href="{{members_directory}}">BNI Business Developers members</a><br>
Any questions or problems please feel free to reach out to either myself or {{inviter_first}}.</p>
<p>Kind Regards,</p>
<p>Andrew Ottewill &amp; Jose Chavez<br>Visitor Host Team<br>BNI Business Developers</p>$h$
 where key = 'welcome_sub';
