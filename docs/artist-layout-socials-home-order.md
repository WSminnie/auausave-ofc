# Page layout, Socials และลำดับศิลปินบน Home

การเปลี่ยนแปลงอยู่ใน working tree ของ `codex/artist-management-homepage` ฐานข้อมูล Supabase ใช้ migration แล้ว ส่วน frontend ยังอยู่ในเครื่อง

## รายงานลำดับเดิมและ migration

ตรวจ `public.site_settings` แถว `homepage` และยืนยันผลหลังรัน [migration](../supabase/migrations/20261205092232_homepage_artist_order.sql) ในโปรเจกต์ `aas-ofc` แล้ว

| ค่า | ลำดับ |
| --- | --- |
| A เดิม · การ์ดศิลปิน | AT01 AUAUSAVE → AT02 AUAU → AT03 SAVE → AT04 MHIIPREAW |
| B เดิม · กลุ่มตารางงาน | AT01 AUAUSAVE → AT02 AUAU → AT03 SAVE → AT04 MHIIPREAW |
| ลำดับหลักหลัง migration | AT01 AUAUSAVE → AT02 AUAU → AT03 SAVE → AT04 MHIIPREAW |

A และ B เดิมตรงกันทั้งสี่ตำแหน่ง จึงใช้ `homeArtistOrder` เดิมเป็นค่าหลักได้โดยไม่สลับศิลปิน เก็บผลก่อนย้ายไว้ที่ `homepageArtistOrderV1` และคง `homeScheduleOrder` เป็นสำเนาสำหรับโค้ดเก่า trigger ทำให้ B ตรงกับ A เมื่ออัปเดตแถว Homepage

ปุ่มจัดลำดับบันทึกเฉพาะค่าลำดับในแถว Homepage ผ่าน `set_homepage_artist_order` ฟังก์ชันตรวจว่ามีศิลปินทุกคนและไม่มี ID ซ้ำ ส่วน `set_artist_page_builder` เขียนเฉพาะ layout ของศิลปินที่เลือก ทั้งสิทธิ์และการรันซ้ำได้รับการทดสอบใน PostgreSQL แยกโดยใช้ข้อมูลจำลองที่ A กับ B มีลำดับต่างกัน ตารางตารางงานจำลองยังเก็บวันเดิม ผู้เยี่ยมชมไม่มีสิทธิ์เรียกฟังก์ชันเขียนลำดับใน Supabase

## Upcoming บน Home

`git log -S 'function unifiedHomeScheduleSection' -- app.js` ชี้ไปที่ commit `7031048` และ `git show HEAD:app.js` ยืนยันว่าเวอร์ชันก่อนแก้งานนี้ส่งลำดับ B ไปสร้าง `artistIndex` สำหรับสีสำรองของป้ายศิลปิน รายการแยกเฉพาะ TODAY และ UP NEXT เรียงตามเวลาเริ่ม และใช้ลำดับงานที่มีอยู่เมื่อเวลาเท่ากัน

ใช้ลำดับ A ที่จุดสร้าง `artistIndex` เดิม และเอาการแทรกหัวกลุ่มศิลปินออก การทดสอบใช้ข้อมูลจากสามงานที่อยู่บน [หน้า Home ที่เผยแพร่จริง](https://auausaveth.com/) เพื่อเทียบผลลัพธ์กับโค้ด local ที่ 390 และ 1440 px ชื่องาน วันและเวลา ป้ายและสีศิลปิน ประเภท เงื่อนไขเข้าร่วม หัว TODAY/UP NEXT และลิงก์ปฏิทินตรงกัน [ผลการเทียบ](../outputs/artist-final/upcoming-production-compare.json)

ค้นทั้งต้นฉบับและสำเนาใน `dist/client` แล้ว ตัวเรนเดอร์ทั้งสองอ่าน A การอ้างถึง B ที่เหลือใน JavaScript คือการคัดลอกค่าจาก A ใน `admin/artist-management.js` และการกัน snapshot เก่าเขียนทับค่าใน `supabase-db.js` ส่วน SQL อ่าน B ครั้งเดียวเพื่อรายงานค่าเดิมแล้วคัดลอกจาก A เมื่อบันทึก

## Bio

เอาช่อง Bio ตัวนับ และการบังคับกรอกออกจาก Overview และฟอร์มเพิ่มหรือแก้ไขเดิม ต้นฉบับและสำเนา `dist/client` ยังคงตัวอ่าน Bio ในหน้า AUAUSAVE และตัวเรนเดอร์โปรไฟล์เดิม คอลัมน์ `artists.bio` และตัวแปลงข้อมูล Supabase เก็บค่าเดิมไว้ การค้น meta description ไม่พบการนำ Bio ไปประกอบโดยตรง

## Page layout, Socials และมือถือ

- Page layout จัดลำดับได้ด้วยการลากและปุ่มลูกศร เลือก Full, 2/3, 1/2 และ 1/3 ซ่อนหรือแสดงส่วน ใส่หรือแก้ส่วน Custom และดูตัวอย่างเดสก์ท็อปหรือมือถือ ฉบับร่างเก็บในเบราว์เซอร์จนกด Save & publish ส่วนที่อยู่แท็บเดียวกันจับคู่ความกว้างตามลำดับ ส่วน Schedule และ Journey ยังเข้าจากแท็บของตนเอง บนมือถือใช้เต็มความกว้าง
- Socials แก้ไขในแถว ตั้ง Active/Inactive จัดลำดับด้วยการลากหรือพิมพ์ตำแหน่ง เปิดลิงก์ทดสอบได้ และดูตัวอย่างบัญชีที่จะแสดงจริง บันทึกเฉพาะ `artists.social_links` เมื่อสำเร็จ หน้าศิลปินแสดงบัญชีที่เปิดและลิงก์ใช้ได้ตามลำดับที่บันทึก
- แท็บหลังบ้านเลื่อนตามแท็บที่เลือกบนมือถือ ปุ่มหลักมีพื้นที่แตะอย่างน้อย 44 px มีชื่อสำหรับโปรแกรมอ่านหน้าจอและวงแหวนโฟกัส ใช้คีย์บอร์ดแทนการลาก และคืนโฟกัสหลังจัดลำดับหรือปิดตัวแก้ไขส่วน Custom

## ไฟล์ที่แก้ในงานนี้

| งาน | ไฟล์ |
| --- | --- |
| Home และการจัดลำดับ | `app.js`, `admin/artist-management.js`, `admin/artist-management.css`, `dist/client/app.js` |
| Page layout, Socials และ Bio | `admin/artist-layout.js`, `admin/artist-layout.css`, `admin/artist-socials.js`, `admin/artist-socials.css`, `admin/artist-profile.js`, `artist-profile.css`, `save-profile-tabs.js` |
| ฐานข้อมูล | `supabase-db.js`, `supabase/migrations/20261205092232_homepage_artist_order.sql` |
| โหลดไฟล์ | `index.html`, `admin/index.html`, `series/index.html` |
| ตรวจพฤติกรรม | `tests/home-upcoming.cjs`, `tests/homepage-management.cjs`, `tests/prepare-homepage-management-browser.cjs`, `tests/homepage-management.browser.mjs`, `tests/artist-layout.browser.mjs`, `tests/artist-profile.browser.mjs`, `tests/entry-assets.cjs` |

## ผลทดสอบ

ทดสอบใน Edge ที่ 390, 834 และ 1440 px ครอบคลุมการจัดลำดับบน Homepage การจำลองบันทึกล้มเหลว การลองใหม่ และการเปิดใหม่หลังบันทึก รวมถึง layout draft ที่ยังอยู่หลังรีโหลด การดูตัวอย่าง การจับคู่ความกว้าง การปิด Diary การบันทึก Socials และการเพิ่มหรือแก้ศิลปินโดยไม่มี Bio การทดสอบที่กดบันทึกใช้ฐานข้อมูลจำลอง ส่วน production ตรวจเฉพาะผล migration และอ่าน Upcoming

[ภาพ Page layout บนมือถือ](../outputs/artist-final/layout-390.png) · [ภาพ Socials บนเดสก์ท็อป](../outputs/artist-final/socials-1440.png) · [ผลทดสอบชุดรวม](../outputs/artist-final/node-tests.txt)
