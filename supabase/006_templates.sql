insert into templates (key, name, subject, body_html, sends_when, updated_by) values
('invite_back', 'Invite back', 'You''re invited back – BNI Business Developers, {{meeting_long}}',
 '<p>Hi {{first}},</p><p>Thanks again for visiting BNI Business Developers. We''d love to see you back on <b>{{meeting_long}}</b>, 6:45am for a 7:00am start at The Mitcham Hotel, 556 Maroondah Highway, Mitcham.</p><p>Please book your seat here: <a href="https://www.trybooking.com/DRCNX">book on TryBooking</a>. Add your coffee order and any allergies when you book.</p><p>Any questions, just reply to this email or contact {{inviter_first}}.</p><p>Kind regards,</p><p>Visitor Host Team<br>BNI Business Developers</p>',
 'When a coordinator presses "Book for next meeting" on a guest', 'Claude (build)')
on conflict (key) do nothing;
