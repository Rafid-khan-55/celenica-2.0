-- Two notices as 12-notices.sql made them, to be there when 13-notice-details.sql runs. Not logged, so the history test is unchanged.
alter table app.notices disable trigger user;
insert into app.notices (body, important) values (repeat('a', 150), false), ('Short one', true);
alter table app.notices enable trigger user;
