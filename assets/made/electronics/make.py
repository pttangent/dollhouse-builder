"""All products, finishes and displays are drawn here and in electro_art and electro_parts."""
from electro_parts import *
from electro_art import silk, vista

S=(-1,1)
GREY='moulded pewter'
SILVER='ABS mist'
NAVY='satin navy'
CORAL='ABS coral'
OAK='pale oak'

def feet(x,y,r,h):
    for i in S:
        for j in S:disc(INK,x*i,y*j,h*.5+.01,r,h+.02,1,16)

def vents(x,y,z,num,pitch,length,width=2,mat=INK):
    for i in range(num):print_panel(mat,x+(i-(num-1)*.5)*pitch,y,z,width,length,width/2,2)

def tv(w,h,base,seed):
    z=base+h/2
    face(DARK,0,0,z,w,h,14,6,1.5)
    face(BLACK,0,13,z-36,w*.81,h*.73,21,20,4,6)
    face(GLASS,0,-7,z,w-3,h-3,2,5,.75)
    picture('evening ridge',vista(seed),0,-8.15,z+3,w-14,h-19,2)
    face(BLACK,0,-4,base+4.45,66,8,10,3)
    mark(GREEN,21,-9.15,base+4,6,1.5)
    for i in S:
        vents(i*w*.31,15,z-36+h*.365+.1,30,6,8,2)
        if base:
            for j in S:
                with frame(i*w*.348,3,base+14,0,0,-i*j*17):
                    with frame(0,j*70,-.5*(base+8),-j*atan2(base+8,140)*180/pi):
                        box(DARK,0,0,0,17,sqrt(140**2+(base+8)**2)+7,11,4)
                    box(INK,0,j*140,-base-11,15,17,6,2)
            face(DARK,i*w*.348,9,base+9,37,29,20,3)
        else:
            face(DARK,i*205,35,z,44,414,27,4)
            for j in S:button(STEEL,i*205,48,z+175*j,8,4)
    if not base:
        for j in S:face(BLACK,0,53,z+138*j,610,42,12,4)

@product
def tv_55():tv(1230,708,64,3)

@product
def wall_tv_65():tv(1447,830,0,8)

@product
def soundbar():
    for s in S:box(INK,s*321,0,3.1,82,62,6.2,8)
    box(BLACK,0,0,35,940,104,59,36,4,8)
    box(MESH,0,-3,34,943,105,52,38,3,9)
    for s in S:
        with frame(446*s,0,0):
            box(DARK,0,0,35,52,110,56,25,3,8)
            box(MESH,0,-1,35,54,111,47,26,2.5,8)
        face(DARK,411*s,-55.5,34,3,50,2,1)
        for j in range(15):
            x=s*(332+j*5)
            print_panel(INK,x,0,66.23,2.8,2*sqrt(39**2-(367-abs(x))**2),1)
    box(DARK,0,0,63,930,99,5,35,1.5,8)
    for s in S:
        disc(MESH,s*367,0,65.65,39,1,0,48)
        ring(BLACK,s*367,0,66,39,1,48,6)
    for i in range(5):disc(BLACK,24*(i-2),0,66,6,1.8,.5,16)
    face(GLASS,0,-55.5,34,106,28,2,10,.5)
    for i in range(9):mark(BLUE,i*6-24,-56.6,34,3,4+(i*5)%10)

def driver(z,y,r,cone):
    with frame(0,y,z,90):
        lathe(BLACK,0,0,0,[(r*.66,-2),(r-2,-2),(r,0),(r,3),(r-1,4),(r*.69,4)],48,True)
        ring(DARK,0,0,4,r-2,2,48)
        ring(INK,0,0,6,.79*r,r*.084,48)
        lathe(cone,0,0,0,[(r*.78,7),(r*.67,5),(r*.45,1.9),(r*.28,.5),
                              (r*.28,-.7),(r*.45,.7),(r*.67,3.8),(r*.78,5.8)],48,loop=True)
        lathe(BLACK,0,0,0,[(r*.31,.3),(r*.3,3),(r*.24,9),(r*.12,13)],32)
        for i in range(6):
            a=(i+.5)*pi/3
            disc(DARK,cos(a)*r*.918,sin(a)*r*.918,4.3,2.6,1,0,10)

def speaker(tall):
    w,d,h=(215,316,955) if tall else (183,242,305)
    base=28 if tall else 6
    feet(w*.4,d*.41,15,base/2 if tall else base)
    if tall:box(DARK,0,0,21,249,339,15,7)
    box(WOOD if tall else OAK,0,0,base+h/2,w,d,h,5,3,4)
    face(BLACK,0,-d/2-6,base+h/2,w-6,h-5,14,6,3)
    front=-d/2-13
    for z in ([285,487,688] if tall else [103]):driver(z,front,w*.423,GOLD if tall else MILK)
    z=base+h-78
    with frame(0,front,z,90):
        disc(DARK,0,0,2,51,6,1.5,48)
        lathe(BLACK,0,0,0,[(46,3.5),(44,9),(40,11),(36,11),(24,8),(16,4.7)],48)
        lathe(GOLD,0,0,0,[(15,4.4),(14,9),(10,13),(5,15)],32)
    if tall:
        button(INK,0,front,96,36,5,2,48)
        rim(DARK,0,front-3,96,35,4)
    for s in S:button(GOLD,25*s,d/2+4,base+59,7,10)

@product
def floor_speaker():speaker(True)

@product
def bookshelf_speaker():speaker(False)

@product
def smart_speaker():
    disc(INK,0,0,3,44,6,2,40)
    lathe(MESH,0,0,0,[(41,4),(49,6),(54,12),(57,22),(58,42),(57,91),(54,105),(50,112),(45,115)],48)
    disc(BLACK,0,0,114,45,5,2,48)
    ring(BLUE,0,0,116,42,1.1,48)
    disc(GLASS,0,0,116.3,40,1.6,.6,48)
    for s in S:
        print_panel(SILVER,s*23,0,117.2,9,1.4)
        for j in S:disc(INK,16*s,20*j,117.2,1,1,0,10)
    print_panel(SILVER,23,0,117.3,1.4,9)
    for i in range(4):disc(LIGHT,0,i*5-7.5,117.3,1.35,.7,0,12)


def clock(x,y,z,h,mat=BLUE,digits='10:24'):
    for k,d in enumerate(digits):
        u=x+(k-(len(digits)-1)*.5)*h*.74
        if d==':':
            for s in S:mark(mat,u,y,z+s*h*.19,h*.12,h*.12)
            continue
        for j in {'0':'abcefg','1':'cf','2':'acdeg','3':'acdfg','4':'bcdf','5':'abdfg','6':'abdefg','7':'acf','8':'abcdefg','9':'abcdfg'}[d]:
            a,b={'a':(0,2),'b':(-1,1),'c':(1,1),'d':(0,0),'e':(-1,-1),'f':(1,-1),'g':(0,-2)}[j]
            mark(mat,u+a*h*.25,y,z+b*h*.25,h*(.09 if a else .44),h*(.41 if a else .09),.4,1)

def knob(x,y,z,r,d,mat=AL):
    button(INK,x,y,z,r+1.6,4,1,32)
    button(mat,x,y-d*.5+.2,z,r,d,1,40)
    mark(DARK if mat==AL else WHITE,x,y-d+.07,z+r*.7,1.7,r*.4,.5)

@product
def turntable():
    feet(167,124,25,19)
    box(WOOD,0,0,43,442,354,50,6)
    box(DARK,0,0,69,438,350,4,5,1)
    disc(INK,-43,0,76,152,12,1,64)
    disc(AL,-43,0,88,154,15,2,72)
    disc(INK,-43,0,96,152,3,1,72)
    disc(GLASS,-43,0,98,150,2,.4,80)
    for r in (62,73,91,95,113,128,144):ring(BLACK,-43,0,99,r,.33,72,4)
    disc(RED,-43,0,99.3,49,1,0,48)
    disc(MILK,-43,0,99.9,24,.4,0,36)
    disc(CHROME,-43,0,101,3.6,14,1,16)
    for r,z,h,m in [(37,75,10,INK),(32,88,21,STEEL),(23,108,22,DARK)]:
        disc(m,151,96,z,r,h,1.4,32)
    tube(AL,[(157,144,116),(151,96,116),(132,-61,116),(104,-92,116),(75,-106,116)],4,16,22)
    tube(DARK,[(155,119,116),(159,155,116)],19,32)
    tube(AL,[(158,147,116),(159,155,116)],20,32)
    with frame(78,-104,111,rz=-28):
        box(BLACK,0,0,0,39,18,11,3)
        box(CORAL,-7,0,-7,17,14,6,1)
        tube(STEEL,[(-12,0,-9),(-15,0,-12)],.6,8)
    disc(DARK,143,-35,86,6,31,1,16)
    box(INK,143,-35,103,24,9,6)
    for i in range(2):disc(AL,147+i*38,-132,76,13,12,1,24)
    disc(AMBER,187,-105,71.5,2,1.5,0,12)

@product
def hifi_amplifier():
    feet(167,118,25,14)
    box(DARK,0,0,78,421,314,130,3)
    for i in S:vents(100*i,8,143.13,23,7,204,3)
    face(AL,0,-161,78,435,136,12,3,1.7)
    face(GLASS,-13,-168,94,205,67,3,4,.6)
    for s in S:
        x=-13+s*49
        mark('ceramic sand',x,-169.7,95,89,45,2)
        for i in range(-7,8):
            with frame(x,-170,64,ry=4.4*i):
                mark(RED if i>4 else BLACK,0,0,42,1,6 if i%3==0 else 3,.3,1)
        with frame(x,-169.98,74,ry=s*18-20):mark(BLACK,0,0,13,1.3,28,.6)
        mark(BLACK,x,-170.12,75,22,5)
    knob(154,-167,84,41,29)
    knob(-159,-167,96,26,22)
    for i in range(3):knob(i*41-54,-167,39,12,15)
    button(BLACK,-179,-168,39,11,5)
    button(AMBER,-179,-170.8,39,2,1,0,12)
    button(DARK,-134,-168,39,8,5)
    button(INK,-134,-171,39,4,2,0,16)
    for i in range(4):face(STEEL,60+i*13,-169,39,9,14,5,1,.5,1)

def lens(x,y,z,r):
    with frame(x,y,z,90):
        lathe(DARK,0,0,0,[(r,-2),(r,7),(r-.8,9),(r*.83,9),(r*.76,3),(r*.72,1)],44,True)
        disc(GLASS,0,0,.84,r*.74,2.8,.6,40)
        ring(BLACK,0,0,3,r*.64,r*.07,40,6)
        lathe('lens',0,0,0,[(r*.61,1.86),(r*.56,3),(r*.4,5),(r*.2,6)],40)

@product
def projector():
    feet(119,78,13,9)
    box(WHITE,0,0,60,329,233,104,21,4,6)
    box(INK,0,0,106,328,232,6,20,2,6)
    box(WHITE,0,0,115,330,234,14,21,3,6)
    lens(77,-116,59,44)
    for i in range(12):mark(GREY,-73,-116.65,24+i*6,126,3,1.5)
    with frame(164.6,0,0,rz=90):
        for i in range(11):mark(GREY,0,0,25+i*6,156,3,1)
    print_panel(INK,76,-72,122.1,67,34,9)
    for i in S:
        tube(DARK,[(76,-72+i*8-5,116),(76,-72+i*8+5,116)],12,28)
    disc(SILVER,-69,22,122,23,2,1,32)
    disc(WHITE,-69,22,123.3,15,2,.7,32)
    for i in range(3):disc(SILVER,-110,i*19+2,122,6,3,1,20)
    button(BLUE,-117,-116.8,96,2.5,2,0,16)

@product
def projection_screen():
    face(BLACK,0,0,681,2260,1320,5,3,1)
    mark('paper',0,-2.7,666,2214,1245,1)
    face(WHITE,0,1,1377,2370,97,94,27,4,7)
    for s in S:
        face(GREY,1178*s,1,1377,22,98,95,6)
        box(STEEL,1090*s,50,1377,62,12,93,4)
        face(BLACK,1178*s,-47,1378,10,38,3)
    face(DARK,0,0,17,2280,34,28,6,3)
    for s in S:face(INK,s*1142,0,17,8,34,29,3)
    tube(INK,[(-45,1,19),(0,27,8),(45,1,19)],3,10,16)

def pad_controls(x,y,z):
    for s in S:
        disc(INK,x+s*26,y-12,z,11,4,1,20)
        disc(BLACK,x+s*26,y-12,z+4,6,8.6,1,16)
        disc(INK,x+s*26,y-12,z+9,9,5,1.3,20)
    for i,c in enumerate([TEAL,CORAL,MILK,NAVY]):
        disc(c,x+48+10*cos(i*pi/2),y+10+10*sin(i*pi/2),z+1,4,4.36,.8,12)
    box(BLACK,x-48,y+10,z+1,25,8,5,2,.8,2)
    box(BLACK,x-48,y+10,z+1,8,25,4.8,2,.8,2)

@product
def game_console():
    box(INK,0,0,5,118,212,10,14)
    box(BLACK,0,0,164,96,220,309,13,3,6)
    for s in S:
        box(WHITE,47*s,0,163.4,21,231,307,9,3,5)
        with frame(s*57.5,0,0,rz=90*s):
            for i in range(27):
                mark(GREY,(i-13)*6,0-.1,251,2.6,67-abs(i-13)*2,1.3)
            mark(SILVER,0,-.1,128,208,1.8)
    vents(0,0,318.7,11,6,172,3,GREY)
    face(DARK,0,-110,167,62,288,2,7)
    mark(INK,-13,-111.1,196,4,128,2)
    mark(BLUE,15,-111.2,275,2,48,1)
    for i in range(2):mark(INK,0,-111.2,49+17*i,15,6)
    button(STEEL,0,-111,96,6,3,1,16)
    with frame(99,-172,0,rz=-17):
        for s in S:
            with frame(51*s,0,0,rz=s*15):
                cushion(WHITE,0,0,20,49,102,40,2.6,24)
                box(INK,0,39,22,32,20,18,6)
        box(WHITE,0,12,26,141,65,30,22,4,6)
        box(DARK,0,25,41,46,29,3,5,1)
        for s in S:
            with frame(s*57,-25,16,rz=s*15):box(GREY,0,0,0,44,33,15,16)
            disc(GREY,s*31,28,41.3,3,2,.6,14)
        pad_controls(0,6,41)
        print_panel(BLUE,0,4,41.1,14,1.8)

@product
def handheld_console():
    box(BLACK,0,0,12.1,174,107,23.8,6,3,5)
    for s in S:
        box(TEAL if s<0 else CORAL,104*s,0,12.25,45,108,24.5,18,4,8)
        box(INK,101*s,51,15,32,8,13,3)
        disc(INK,103*s,16*(-s),24,13,3,1,24)
        disc(BLACK,103*s,16*(-s),28,8,8,1,20)
        disc(INK,103*s,16*(-s),32,11,4,1,24)
        for i in range(4):
            disc(BLACK,103*s+11*cos(i*pi/2),s*16+11*sin(i*pi/2),25,4,4,.8,16)
        disc(DARK,92*s,-39,24,4,2,.5,12)
    with frame(0,0,24.15,-90):picture('tidal inlet',vista(9),0,0,0,151,85,4)
    for s in S:vents(s*59,-47,24.12,9,3,3,1.4,GREY)



def keybank(pitch,z,low):
    rows=[[1.25]*3+[6.25]+[1]*5,[2.25]+[1]*10+[1.75,1],
          [1.75]+[1]*11+[2.25],[1.5]+[1]*12+[1.5],[1]*13+[2]]
    for i,row in enumerate(rows):
        u=-sum(row)*pitch*.5
        for j,k in enumerate(row):
            w,d=pitch*k-1.3,pitch-1.3
            x=u+pitch*k/2
            y=(i-2)*pitch
            col=BLACK if low else (CORAL if (i,j) in ((4,0),(2,12)) else NAVY if k>1.1 or i==0 else MILK)
            with frame(x,y,z,rx=0 if low else (2-i)*2.2):
                profile=[(-.6,0),(.8,.15),(1.3,.68)] if low else [(-1,0),(1,0),(8+i*.55,1.75),(8.8+i*.55,2.5)]
                skin(col,[[(a,b,h) for a,b in corners(w-2*r,d-2*r,1.8,1)] for h,r in profile])
            u+=pitch*k

@product
def slim_laptop():
    feet(125,82,6,1.8)
    box(AL,0,0,6.8,317,221,10.5,11,3,6)
    box(AL,0,0,12,317,221,2,11,.65,6)
    print_panel(INK,0,32,13.1,275,95,6)
    with frame(0,32,0):keybank(18.1,13.2,True)
    print_panel(GREY,0,-61,13.1,134,80,6)
    print_panel(AL,0,-61,13.2,131,77,5)
    for s in S:
        vents(146*s,31,13.1,5,1.6,85,.7,GREY)
        with frame(s*158.6,0,0,rz=s*90):
            for i in range(2):mark(INK,65*s-i*17*s,0,7,10,3.6,1.6)
    tube(DARK,[(-124,102,14),(124,102,14)],5,24)
    with frame(0,102,14,-13):
        face(AL,0,0,103,317,208,5,10,1.3,6)
        face(GLASS,0,-2.55,103,315,206,1,9,.3,6)
        picture('silk dock',silk(2,1.6),0,-3.18,106,304,190,4)
        button('lens',0,-3.2,203,1.7,.4,0,10)

def monitor(w,h,low,kind):
    aio=kind==1
    wide=kind==2
    m=AL if aio else DARK
    c=low+h/2
    if wide:
        for s in S:
            with frame(0,59,0,rz=s*59):
                box(DARK,0,-148,9,29,284,17,8)
                box(INK,0,-268,2,27,35,4,6)
        box(BLACK,0,92,8,99,98,16,11)
    else:
        box(m,0,23,5.9,218 if aio else 245,192,10,11,2,6)
        box(INK,0,20,1,198,179,2,9)
    with frame(0,66,5,5):
        box(m,0,0,c*.5,85 if aio else 55,15 if aio else 37,c,6,3,5)
        face(m,-.1,-9,c-12,64,76,68,9)
        if not aio:face(INK,0,-19,69,29,57,2,14,.5,6)
    face(m,0,0,c,w,h,14 if aio else 20,10,2,6)
    if not aio:
        face(BLACK,0,20,c,w*.67,h*.65,32,26,4,7)
        for s in S:vents(s*w*.19,22,c+h*.325+.1,29,6,17,2)
    y=-7 if aio else -10
    face(INK,0,y,c,w-2,h-2,2,9,1,5)
    d=58 if aio else 13
    a=(w-14)/(h-d-7)
    pixels=vista(12,a,True) if wide else silk(5 if aio else 10,a)
    picture('desktop',pixels,0,y-1.2,c+(d-7)/2,w-14,h-d-7,3)
    face(m,0,y-1.3,low+d*.46,w-7,d*.88,2,3,.7)
    mark(GREEN,w*.44,y-2.45,low+6,5,1.6)
    if aio:
        button('lens',0,y-1.2,low+h-4,2.6,1,0,16)
        for s in S:mark(GREY,s*21,y-1.2,low+h-4,3,2)

@product
def monitor_27():monitor(612,357,116,0)

@product
def ultrawide_monitor():monitor(817,357,128,2)

@product
def all_in_one():monitor(548,367,88,1)

@product
def desktop_tower():
    feet(79,156,18,18)
    box(DARK,0,0,237,212,418,439,5)
    for s in S:
        with frame(s*106,0,233,rz=s*90):
            face(BLACK,0,-1,0,405,433,4,4,1)
            for j in S:
                for k in S:button(DARK,188*j,-3,202*k,5,4,.7,12)
            if s>0:
                for j in range(17):mark(DARK,105,-3.1,-176+j*5,139,2)
    face(INK,0,-211,237,213,435,10,6)
    face(MESH,-24,-218,236,150,427,6,5)
    for i in range(13):face(OAK,i*11-90,-223,236,6,418,12,2,1,2)
    face(BLACK,78,-220,237,51,436,17,4)
    button(DARK,78,-229,417,11,4)
    rim(BLUE,78,-231,417,8,.8,24,6)
    for i in range(2):
        mark(INK,78,-228.65,374-i*22,17,8)
        mark('satin navy',78,-228.8,374-i*22,13,3)
    button(DARK,78,-228.5,328,4,2,.4,16)
    vents(0,4,456.65,31,5,302,2.5)

@product
def mechanical_keyboard():
    for s in S:box(INK,112*s,-41,1.25,27,13,2.5,3)
    with frame(0,0,13.2,4):
        box(NAVY,0,0,0,310,111,16,8,3,5)
        box(AL,0,0,7,308,109,4,8,1,4)
        box(INK,0,0,9,293,98,3,5,1)
        keybank(19.05,10.4,False)
        for s in S:
            with frame(s*154.5,0,0,rz=s*90):
                face(DARK,0,0,0,76,6,2,3)
                for j in S:button(AL,31*j,-1.3,0,1.6,1,0,10)
        for i in range(6):
            y=19*i-47
            print_panel(DARK,-150,y,9.1,3,10,1.5)
        for i in range(3):disc(BLUE,151,31-i*7,9.2,1.3,.6,0,10)
    for s in S:box(INK,112*s,39,4.55,27,13,9.1,3)


@product
def mouse_mat():
    box(INK,0,0,1.3,265,215,2.6,12,.7,6)
    box(MESH,0,0,2.9,264,214,1,12,.3,6)
    with frame(17,-7,3.3,rz=162):
        loft(INK,0,0,[(0,55,98),(3,63,109),(12,65,110),(16,64,107)],2.44)
        loft(MILK,0,0,[(13,65,110),(17,66,111),(24,63,105,0,-3),
             (32,58,79,0,-10),(38,48,54,0,-16),(41,31,32,0,-17),(42,14,15,0,-17)],2.35)
        tube(DARK,[(0,55.4,16),(0,49.7,24),(0,29.7,32),(0,11.6,37),(0,-1,40.5)],.96,8,4)
        for s in S:
            tube(SILVER,[(0,-1,40.4),(15*s,-3,39.9),(25*s,-4,35.3),(31*s,-5,27),(32*s,-5,16)],.8,8,6)
        with frame(0,7,38,rx=-17):
            box(SILVER,0,0,0,7,13,3,3,1,4)
        tube(BLACK,[(-4,24,28),(4,24,28)],9.6,28)
        for i in range(10):
            t=i*.2+.45
            tube(GREY,[(-3.8,24+9.5*cos(t),28+9.5*sin(t)),(3.8,24+9.5*cos(t),28+9.5*sin(t))],.45,6)
        for y in (0,15):box(GREY,-31,y,18,4,13,5,1.7)
        disc(GREEN,0,-24,41.8,1.3,1,0,12)

def mobile(phone):
    w,h,t=(73,151,8) if phone else (249,177,7)
    m=DARK if phone else AL
    if phone:
        disc(INK,0,15,2,49,4,1.5,36)
        disc(AL,0,15,6,50,8,2,40)
        tube(AL,[(0,37,7),(0,37,114),(0,27,121)],7,16,9)
        tube(WHITE,[(0,61,5),(0,84,2),(26,112,2),(81,107,2),(117,71,2)],1.8,10,27)
        with frame(117,71,2.6,rz=45):
            box(WHITE,0,-4,0,9,15,5,2)
            box(STEEL,0,-14,0,8,7,3,1)
        button(BLUE,0,-34.8,6,1.6,1,0,12)
    else:
        box(AL,0,26,3,143,118,6,10)
        with frame(0,44,4,rx=-6):box(AL,0,0,56,72,8,114,3)
        tube(DARK,[(-42,53,110),(42,53,110)],10,24)
    with frame(0,-15,19,-17 if phone else -23):
        if phone:button(WHITE,0,10,h*.56,28,14,2,40)
        else:face(AL,0,17,91,110,64,29,10)
        face(m,0,0,h*.5,w,h,t,12,1.3,7)
        face(GLASS,0,-t/2,h*.5,w-.9,h-1,.9,11,.3,7)
        b=3 if phone else 9
        a=(w-2*b)/(h-2*b)
        picture('lock screen',silk(4 if phone else 7,a,False),0,-t/2-.6,h/2,w-2*b,h-2*b,10 if phone else 5)
        mark(INK,0,-t/2-.75,h-b-5,19 if phone else 8,4.5,2.25)
        clock(0,-t/2-.84,h*.77,11 if phone else 15,LIGHT)
        mark(WHITE,0,-t/2-.93,b+4,22,1)
        for s in S:
            box(m,s*w/2,0,h*.68,1.8,3.4,23,1,.6)
            if not phone:
                with frame(73*s,0,1):box(AL,0,2,-3,24,25,6,2)
                box(AL,73*s,-8,1,23.6,5,11,2)

@product
def tablet_stand():mobile(False)

@product
def phone_charger():mobile(True)

@product
def wifi_router():
    feet(82,48,6,5)
    box(INK,0,0,16,225,146,23,17,4,6)
    box(NAVY,0,0,30,228,149,14,17,4,6)
    for s in S:
        vents(67*s,9,37.1,16,4.6,94,2.3)
        for j in (0,1):
            x=s*(91 if j else 36)
            tube(BLACK,[(x,63,20),(x,84,20)],9,16)
            with frame(x,83,20,-6,-s*(14 if j else 3)):
                disc(DARK,0,0,13,7,24,1,16)
                loft(BLACK,0,0,[(18,14,11),(29,16,11),(151,12,8),(158,10,7),(160,5,4)],3,16)
    for i in range(8):
        mark(GREEN if i!=4 else INK,(i-3.5)*13,-74.65,30,5,1.8,1)
    for i in range(4):box(AMBER if not i else GREY,21*i-32,73,15,17,3,13,1)

@product
def inkjet_printer():
    feet(162,107,12,6)
    box(WHITE,0,0,65,438,317,120,15,4,6)
    box(BLACK,0,0,123,435,315,15,14)
    box(WHITE,0,0,144,438,317,33,14,3,5)
    box(GREY,0,0,162,425,308,4,13,1)
    box(WHITE,0,-2,170,427,307,15,14)
    face(INK,0,-158.7,76,302,70,5,6)
    face(DARK,0,-161,61,268,40,6,4)
    box(GREY,0,-216,46,252,129,7,6)
    box(SILVER,0,-300,45,218,55,6,4)
    box('paper',0,-216,51,210,135,2,1,.4)
    face(WHITE,0,-164,26,356,27,14,4)
    mark(GREY,0,-171.2,31,107,6,3)
    with frame(31,-172,125,rx=-20):
        face(BLACK,0,0,0,213,52,28,5)
        picture('abstract preview',vista(4),0,-14.15,0,68,39)
        for i in S:
            for j in range(3):button(GREY,i*(49+18*j),-14,0,6,3,.8,16)
    button(BLACK,-179,-158,129,10,6)
    rim(GREEN,-179,-161,129,6,.7,24,6)
    with frame(0,142,128,-16):
        box(GREY,0,0,62,252,9,141,3)
        box('paper',0,-6,98,211,5,182,1)
        for s in S:box(SILVER,s*110,-5,34,10,18,50)

@product
def webcam_ring():
    disc(INK,0,24,3,82,6,2,48)
    disc(DARK,0,24,8,82,9,3,48)
    disc(BLACK,0,24,18,24,16,3)
    disc(DARK,0,24,125,11,214,1)
    disc(STEEL,0,24,210,12,13,1)
    button(BLACK,0,13,226,17,47)
    with frame(0,0,355,90):
        lathe(BLACK,0,0,0,[(132,-14),(135,-10),(135,6),(133,9),(105,9),(103,6),(103,-10),(106,-14)],72,True)
        lathe(LIGHT,0,0,0,[(133,8),(133,11),(129,15),(110,15),(105,11),(105,8)],72,True)
    tube(BLACK,[(0,12,248),(0,12,342)],5,12)
    face(BLACK,0,8,353,83,34,32,15,3,6)
    lens(0,-8,353,15)
    for s in S:
        for i in range(4):mark(GREY,(21+4*i)*s,-8.2,353,1.6,10)
    button(GREEN,19,-8.38,363,1.5,1,0,12)


def pull(x,y,z,length,vertical=False,mat=STEEL,r=11,reach=48):
    with frame(x,y,z,ry=90 if vertical else 0):
        for s in S:
            tube(mat,[(s*(length/2-24),3.6,0),(s*(length/2-24),-reach,0)],r*.84,20)
        with frame(0,-reach,0,ry=90):disc(mat,0,0,0,r,length,2,24)

def laundry(dryer):
    m=WHITE
    feet(248,221,24,22)
    box(m,0,69,426,595,413,810,4)
    box(m,0,-201,50,588,171,57,3)
    for s in S:
        box(m,293*s,-210,426,9,157,809,3)
        with frame(s*297.7,4,436,rz=90*s):
            for j in range(3):face('ABS mist',(j-1)*110,0,0,7,550,1,3,.4,2)
    box(m,0,-7,839,600,580,22,4)
    face(INK,0,-282,767,589,123,14,2)
    face(DARK if dryer else m,0,-289,767,593,117,17,3)
    face(GREY,-186,-298,768,202,101,3,2)
    face(BLACK if dryer else m,-186,-300,768,198,96,4,2)
    mark(SILVER,-186,-302.15,794,140,23,10)
    face(STEEL if dryer else m,-186,-305,800,146,13,13,4)
    face(GLASS,176,-299,772,193,72,4,4)
    clock(178,-301.15,779,19,AMBER if dryer else BLUE,'1:35')
    for i in range(5):mark(SILVER,110+i*32,-301.2,749,17,2)
    knob(-9,-299,769,38,22,AL)
    for i in range(19):
        a=i*pi/13-.6
        mark(GREY,-9+49*cos(a),-297.7,769+49*sin(a),3,3)
    # An annular front pressing leaves the optical path to the rear of the drum open.
    with frame(0,-295,402,90):
        outer=corners(593,602,4,19)
        def edge(delta):return [(x,y,delta) for x,y in outer]
        def hole(r,delta):
            return [(r*cos(a),r*sin(a),delta) for a in (pi/4+(i-9.5)*pi/40 for i in range(80))]
        skin(m,[edge(-10),edge(0),hole(178,0),hole(178,-10)],True)
        disc(DARK,0,0,-141,174.3,6,0,48)
        lathe(STEEL,0,0,0,[(138,-139),(163,-132),(166,-115),(166,-20),(161,-12)],64,False,False)
        for r in [53,111,138]:ring(STEEL,0,0,-137,r,4,48,6)
        for i in range(3):
            with frame(rz=120*i+8):
                box(STEEL,0,146,-77,43,27,119,12,4,5)
                with frame(0,84,-137):box(STEEL,0,0,1,26,102,9,10)
            for j in range(8):
                a=(i*8+j)*pi/12
                for r in (70,92,126):disc(INK,r*cos(a),r*sin(a),-137,4,3,0,8)
        lathe(INK,0,0,0,[(188,-16),(191,7),(182,11),(158,10),(146,-7),(155,-26),(169,-26)],64,True)
        lathe(DARK if dryer else CHROME,0,0,0,[(224,-2),(228,3),(228,23),(225,27),(210,32),(204,29),(201,0)],72,True)
        lathe(BLACK,0,0,0,[(210,1),(213,22),(209,32),(201,36),(161,37),(153,32),(151,15),(154,4)],72,True)
        ring(DARK if dryer else STEEL,0,0,35,157,2.8,64,6)
        lathe(SMOKE,0,0,0,[(155,22),(154,29),(139,34),(104,38),(60,40)],64,False,False)
        # Inner cap faces the observer, with no second layer of tint.
        part(SMOKE,[(60*cos(i*pi/32),60*sin(i*pi/32),40) for i in range(64)],[tuple(range(64))])
    face(m,0,-287,61,593,76,16,3)
    if dryer:
        face(SILVER,-118,-295,61,306,62,2,4)
        for i in range(7):mark(INK,-118,-296.15,38+8*i,278,4)
        face(SILVER,161,-295,61,227,64,2,4)
        face(m,161,-297,61,222,60,3,4)
    else:
        face(SILVER,194,-295,61,129,64,2,5)
        face(m,194,-296,61,125,60,3,5)
        mark(GREY,194,-297.65,85,46,4)

@product
def washing_machine():laundry(False)

@product
def tumble_dryer():laundry(True)

@product
def dishwasher():
    box(INK,0,16,58,555,499,116,4)
    box(STEEL,0,22,442,594,525,771,4)
    box(STEEL,0,-2,838,598,594,24,4)
    face(DARK,0,-246,459,591,738,19,4)
    face(STEEL,0,-273,409,594,630,43,4)
    face(STEEL,0,-273,777,596,99,45,4)
    face(DARK,0,-296,783,214,58,5,15)
    face(STEEL,0,-305.6,803,222,21,23,5)
    face(GLASS,185,-296,781,113,40,4,4)
    clock(185,-298.2,781,15,AMBER,'2:15')
    for i in range(4):
        x=-252+34*i
        button(DARK,x,-295,773,10,5,1,24)
        button(AL,x,-297.7,773,8,4,1,20)
        mark(GREEN if i==1 else GREY,x,-295.7,799,4,3)
    for s in S:
        with frame(297.1*s,0,0,rz=s*90):
            for i in range(3):mark(DARK,0,0,125+i*11,370,3)
    for i in range(4):mark(DARK,0,-233.65,18+i*11,418,3)

def fridge(kind):
    mini=kind==0
    french=kind==2
    w,d,h=[(477,460,842),(600,610,1850),(908,655,1790)][kind]
    m=[TEAL,WHITE,STEEL][kind]
    y=-d/2
    feet(w*.4,d*.405,23,26)
    box(m,0,0,(h+23)/2,w,d,h-23,8,4,5)
    box(INK,0,y+15,50,w-35,47,69,5)
    if not mini:
        for j in range(4):mark(GREY,0,y-8.65,30+j*12,w*.8,3)
    def door(x,b,t,width):
        face(INK,x,y-5,(b+t)/2,width-8,t-b-4,13,5)
        face(m,x,y-37,(b+t)/2,width,t-b,55,8,4,6)
    if mini:
        face(INK,0,y-5,458,w-19,748,13,13)
        face(TEAL,0,y-37,458,w-4,753,56,21,4,7)
        face(TEAL,0,y-63,458,w-15,743,11,24,3,8)
        face(DARK,0,y-69,h-72,339,58,5,17)
        face(STEEL,0,y-83,h-57,360,24,32,11,3,6)
        for s in S:
            face(CHROME,176*s,y-75,h-60,19,33,43,8)
            box(DARK,192*s,y-21,80,54,83,13,5)
        box(DARK,w/2-31,y-24,h-5,46,76,9)
        box(STEEL,0,y-9,64,418,5,7,2)
        for i in range(21):mark(GREY,(i-10)*17,y-8.82,42,7,21,3)
        for s in S:
            with frame(s*(w/2+.12),0,0,rz=s*90):
                for j in range(7):mark(DARK,57*s,0,85+j*10,158,4)
    elif french:
        for s in S:
            door(s*w/4,668,h-4,w/2-6)
            pull(53*s,y-64,1130,761,True,AL,14,55)
            box(STEEL,s*(w/2-50),y-7,h-3,88,123,12,6)
        door(0,83,657,w-4)
        pull(0,y-64,581,772,False,AL,15,56)
        face(DARK,-260,y-65,1198,255,352,5,14)
        face(GLASS,-260,y-69,1326,247,88,6,9)
        for j in range(5):mark(BLUE,-328+j*34,y-72.12,1327,14,3)
        face(BLACK,-260,y-78,1172,107,152,23,17)
        box(DARK,-260,y-97,1043,247,76,23,8)
        box(BLACK,-260,y-99,1268,231,78,36,8)
        disc(STEEL,-260,y-109,1243,19,24,2,28)
        vents(-260,y-100,1054.7,23,9,48,3)
    else:
        door(0,80,673,w-5)
        door(0,685,h-3,w-5)
        for z,length in [(461,325),(984,463)]:pull(-236,y-64,z,length,True,STEEL,12,47)
        face(GLASS,0,y-65,1480,66,181,4,8)
        clock(0,y-67.2,1528,19,BLUE,'04')
        for i in range(3):mark(GREY,0,y-67.25,1430+i*22,31,3)
        for z in [677,h-5]:box(SILVER,260,y-16,z,52,63,13,4)

@product
def tall_fridge():fridge(1)

@product
def french_door_fridge():fridge(2)

@product
def mini_fridge():fridge(0)


def window(x,y,z,w,h):
    face(INK,x,y,z,w,h,3,14)
    face(DARK,x,y-2,z,w-31,h-22,3,12)
    for j in S:
        face(BLACK,x,y-4,z+j*.28*h,w-33,13,3,2)
        tube(STEEL,[(x-w*.43,y-7,z+j*.25*h),(x+w*.43,y-7,z+j*.25*h)],3,12)
    mark(SMOKE,x,y-10.3,z,w-3,h-3,13)

@product
def wall_oven():
    box(DARK,0,0,52,555,510,104,4)
    box(OAK,0,10,1126,600,562,2052,3)
    face(INK,0,-275,1126,590,2040,10,3)
    for z,h in [(260,310),(576,312),(1744,808)]:
        face(OAK,0,-289,z,596,h,21,3)
        pull(0,-298,z+(h/2-46)*(1 if z<900 else -1),276,False,DARK,8,34)
    face(STEEL,0,-292,1036,598,594,28,4)
    face(GLASS,0,-307,989,594,492,6,4)
    window(0,-311,960,461,304)
    face(GLASS,0,-307,1287,193,69,4,2)
    clock(0,-309.15,1290,23,AMBER)
    for s in S:
        knob(s*203,-306,1286,29,26,AL)
        for i in range(9):
            t=i*pi/8
            mark(BLACK,s*203+37*cos(t),-306.16,1286+37*sin(t),3,3)
    pull(0,-309,1196,545,False,AL,14,47)
    for j in range(3):mark(BLACK,0,-306.2,1239+3*j,512,1.4)

@product
def induction_hob():
    box(DARK,0,0,6,578,497,12,7)
    box(GLASS,0,0,13,590,520,6,8,1.6,5)
    for x,y,r in [(-144,-98,113),(137,-94,83),(-146,124,77),(135,121,99)]:
        ring(GREY,x,y,16.1,r,1.1,64,5)
        if r>95:ring(GREY,x,y,16.1,r*.67,.82,52,4)
        for a in (0,90):
            with frame(x,y,16.2,rz=a):print_panel(GREY,0,0,a*.001,23,1.3)
    for i in range(17):print_panel(AMBER if i<6 else GREY,(i-8)*9,-229,16.2,4,6+i*.5)
    for s in S:
        print_panel(SILVER,s*94,-229,16.2,14,2)
        ring(SILVER,s*145,-229,16.2,8,.9,24,5)
    print_panel(SILVER,94,-229,16.3,2,14)

@product
def microwave():
    feet(196,125,15,13)
    box(STEEL,0,0,149,488,341,273,6)
    box(DARK,0,-166,149,487,17,271,5)
    face(GLASS,-49,-187,149,388,266,31,5)
    face(DARK,-59,-203,149,315,185,3,12)
    face(INK,-59,-205,149,302,172,2,9)
    face(MESH,-59,-206,149,297,164,.4,8,.1)
    mark(SMOKE,-59,-206.3,149,300,169,9)
    pull(116,-202,149,238,True,AL,11,38)
    face(BLACK,196,-186,149,91,266,28,4)
    face(GLASS,196,-200,230,78,51,3,3)
    clock(196,-201.7,231,16,GREEN)
    knob(196,-200,82,29,18,AL)
    for i in range(3):
        for j in range(2):face(GREY,179+j*34,-201,134+i*24,26,14,4,4,1,2)
    vents(-96,61,285.6,24,7,107,3)
    with frame(244.15,0,0,rz=90):
        for i in range(12):mark(GREY,52,0,54+8*i,154,3.8)

@product
def toaster():
    feet(105,49,13,9)
    box(INK,0,0,18,282,163,20,26,3,5)
    loft(RED,0,0,[(22,275,160),(27,289,168),(43,296,172),(133,295,171),(160,283,163),(174,258,151),(178,240,143)],4.5,48)
    box(STEEL,0,0,178,241,144,7,25,2,6)
    for s in S:
        box(DARK,0,s*32,181,180,42,3,7,.9)
        print_panel(INK,0,s*32,182.6,173,36,6)
        for j in S:
            tube(AL,[(-82,s*32+j*13,183),(82,s*32+j*13,183)],1.4,10)
            for i in range(6):box(GREY,25*i-62,s*32+j*16,183,3,5,2,1,.6,1)
    with frame(147,0,92,rz=90):
        face(DARK,0,0,0,13,107,6,6)
        box(DARK,0,-12,31,8,24,9)
        box(BLACK,0,-26,31,57,20,14,6)
        face(CHROME,0,-36,31,44,6,2,3)
    knob(76,-85,61,18,11,DARK)
    for i in range(3):button(CHROME,25-i*33,-86,60,8,5,1,20)
    rim(AMBER,25,-88,60,8,.8,20,5)
    box(DARK,0,-82,17,126,8,11,4)

@product
def coffee_machine():
    feet(92,120,14,11)
    box(BLACK,0,0,26,257,329,31,15,4,5)
    box(STEEL,0,57,173,241,179,289,14,3,5)
    box(SMOKE,0,139,177,235,68,300,13)
    box(BLACK,0,140,331,238,73,14,13)
    box(BLACK,0,-101,46,247,139,24,11)
    box(STEEL,0,-101,59,235,130,5,10,1)
    vents(0,-101,61.65,24,9,105,4)
    box(STEEL,0,-20,281,252,260,111,19,4,6)
    box(BLACK,0,-24,338,251,260,13,17,3,5)
    box(AL,0,-22,345,227,234,3,12,1)
    vents(0,-13,346.6,16,12,158,4,GREY)
    for s in S:
        for i in range(2):
            x=(63+i*32)*s
            button(DARK,x,-150,282,12,5,.8,16)
            button(AL,x,-153,282,9,3,.8,16)
            mark(GREEN if i else GREY,x,-150.2,306,4,3)
    button(DARK,0,-151,282,33,8,2,36)
    button(MILK,0,-156,282,28,3,1,36)
    for i in range(13):
        a=i*pi/12
        mark(DARK,23*cos(a),-157.7,282+23*sin(a),2,2)
    tube(RED,[(0,-158,282),(12,-158,298)],1,8)
    disc(DARK,-22,-98,213,49,29,2,36)
    disc(CHROME,-22,-98,191,41,22,2,36)
    for s in S:disc(STEEL,-22+13*s,-98,174,5,17,1,16)
    tube(STEEL,[(-10,-121,193),(36,-169,189)],10,16)
    tube(BLACK,[(36,-168,190),(69,-286,184)],15,24)
    tube(CHROME,[(92,-77,228),(92,-77,166),(103,-132,126),(103,-132,95)],6,12,21)
    tube(INK,[(92,-77,170),(98,-103,147)],11,16)
    disc(DARK,103,-132,102,8,22,1,16)


@product
def kettle():
    disc(INK,0,0,7,80,14,3,48)
    disc(CHROME,0,0,16,81,6,2,48)
    lathe(TEAL,0,0,0,[(75,18),(82,22),(86,33),(87,56),(85,117),(80,160),(73,186),(66,194),(60,196)],52)
    disc(DARK,0,0,195,61,5,1,40)
    lathe(STEEL,0,0,0,[(60,197),(59,199),(44,203),(27,204)],40)
    disc(BLACK,0,0,207,20,13,3,32)
    tube(BLACK,[(62,0,177),(127,0,177),(146,0,148),(141,0,55),(71,0,32)],13,16,35)
    tube(STEEL,[(75,0,35),(99,0,43)],14,20)
    with frame(-61,0,139,ry=-42):
        loft(STEEL,0,0,[(0,64,76),(25,57,72),(61,32,56),(82,23,52)],2,32)
        print_panel(INK,0,0,82.1,17,45,8,7)
    face(DARK,0,-83,96,21,102,10,10,2,5)
    face(SMOKE,0,-88.2,96,17,98,1,8,.4,5)
    for i in range(6):mark(MILK,0,-88.85,61+14*i,10 if i%2 else 6,1.7)
    box(BLACK,99,0,24,40,25,10,4)
    print_panel(BLUE,109,0,29.1,6,13,2)

@product
def rice_cooker():
    feet(78,91,14,11)
    loft(GREY,0,0,[(9,213,237),(13,240,265),(30,266,300)],3.1)
    loft(MILK,0,0,[(24,259,294),(33,270,305),(63,277,311),(164,272,305),(181,266,302)],3.1)
    loft(GREY,0,0,[(178,268,303),(182,268,303)],3.1)
    loft(MILK,0,0,[(181.7,267,302),(193,267,302),(211,258,293),(226,223,255),(232,157,187)],3.1)
    with frame(0,67,228,rx=-6):
        disc(GREY,0,0,0,35,9,2,32)
        disc(STEEL,0,0,4,31,6,2,32)
        vents(0,0,7.1,7,5,24,2)
    face('ceramic sand',0,-149,103,153,83,17,24,4,5)
    face(GLASS,0,-158,110,86,38,3,7)
    clock(0,-159.65,110,16,AMBER)
    for s in S:
        for j in range(2):
            button(WHITE,59*s,-157,91+j*24,8,4,.8,16)
        face(MILK,s*21,-158,78,32,11,4,5)
        with frame(137*s,0,148,rz=s*90):
            button(GREY,0,0,0,18,12,2,24)
            button(MILK,0,-6,0,15,5,1,24)
    face(STEEL,0,-151,182,69,19,14,8)
    tube(MILK,[(-143,0,148),(-143,0,261),(-112,0,283),(112,0,283),(143,0,261),(143,0,148)],9,12,32)

@product
def blender():
    feet(60,58,11,10)
    loft(NAVY,0,0,[(9,168,159),(15,184,176),(41,187,182),(96,163,151),(124,138,136)],4)
    disc(STEEL,0,0,125,72,14,2,40)
    disc(INK,0,0,142,67,24,2,40)
    with frame(0,-82,62,-12):
        knob(0,0,0,24,17,AL)
        for s in S:button(BLACK,s*54,0,0,11,6,1,20)
        mark(BLUE,0,-1,32,5,2)
    disc(STEEL,0,0,158,61,17,1,36)
    loft('glass clear',0,0,[(162,120,120),(178,126,129),(322,158,158),(351,173,168,-6,0),(367,194,170,-15,0)],3,32)
    for s in S:
        for t in S:
            tube(SMOKE,[(s*49,t*49,176),(s*63,t*63,325),(s*64-5,t*66,364)],3,8)
    disc(DARK,0,0,171,21,16,1,24)
    for a in (0,90):
        with frame(0,0,181,ry=8,rz=a):box(STEEL,0,0,0,106,14,3,2)
    for i in range(7):
        z=199+21*i
        face(GREY,0,-(66+.105*(z-192)),z,22 if i%2 else 13,2,2,1,.4,1)
    tube(SMOKE,[(70,0,337),(123,0,337),(133,0,308),(117,0,209),(60,0,206)],11,12,23)
    tube(NAVY,[(133,0,308),(117,0,212)],12,16)
    box(INK,-10,0,370,194,175,17,53,3,6)
    disc(BLACK,0,0,380,48,9,2,36)
    disc(SMOKE,0,0,388,32,16,2,28)

@product
def air_fryer():
    feet(92,96,16,14)
    loft(BLACK,0,0,[(12,235,256),(25,260,258),(57,276,277),(195,291,303),(276,285,315),(310,253,273),(318,212,228)],3.7,52)
    box(DARK,0,0,197,303,328,6,91,2,8)
    loft(NAVY,0,-49,[(25,247,188),(41,270,201),(95,284,218),(191,301,233)],3.7,44)
    loft(GOLD,0,-49,[(187,301,233),(190,302,234),(193,301,233)],3.7,44)
    with frame(0,-154,247,-15):
        face(GLASS,0,1,0,166,83,22,27,4,6)
        clock(0,-10.2,9,21,AMBER,'0:15')
        for i in range(5):mark(SILVER,i*24-48,-10.2,-19,11,3)
        for s in S:button(DARK,s*60,-10,9,11,2,1,20)
    box(DARK,0,-183,157,69,70,49,16,4,5)
    box(BLACK,0,-210,103,46,40,142,18,4,6)
    face(GOLD,0,-230,101,24,119,3,8)
    box(INK,0,-197,183,35,31,6,7)
    box(DARK,0,0,317,216,230,6,76,2,7)
    vents(0,49,320.2,13,9,53,4)

@product
def stand_mixer():
    feet(72,103,12,11)
    loft(RED,0,0,[(9,222,307),(17,245,337),(31,241,336),(42,224,324),(46,205,318)],3.1,44)
    loft(RED,0,109,[(37,175,112),(72,153,110),(159,112,97),(226,136,132),(271,152,154)],2.6,36)
    disc(DARK,0,-63,46,86,12,2,36)
    disc(STEEL,0,-63,55,70,17,2,40)
    lathe(STEEL,0,-63,0,[(62,61),(72,65),(88,82),(101,118),(108,165),(110,205),(113,210),(111,213),(107,212),(105,165),(99,119),(85,85),(68,71),(56,69)],56,False)
    tube(CHROME,[(107,-63,193),(154,-63,191),(159,-63,126),(93,-63,104)],7,12,19)
    with frame(0,-3,286):
        loft(RED,0,0,[(-43,143,292),(-34,174,333),(-10,182,352),(23,180,350),(46,166,333),(61,132,305),(68,89,236)],3.3,48)
        loft(STEEL,0,0,[(-10,183,353),(-8,186,356),(13,186,356),(15,183,353)],3.3,48)
        button(CHROME,0,-175,5,31,13,2,32)
        button(DARK,0,-182,5,26,6,1,32)
        button(RED,0,-185,5,21,3,1,28)
    disc(DARK,0,-68,242,59,18,2,36)
    disc(STEEL,0,-68,228,17,26,2,24)
    disc(AL,0,-68,192,7,70,1,16)
    for a in range(0,180,30):
        with frame(0,-68,160,rz=a):
            tube(STEEL,[(0,0,11),(-38,0,-7),(-43,0,-54),(0,0,-78),(43,0,-54),(38,0,-7),(0,0,11)],2,8,15)
    with frame(76,101,218,rz=90):
        button(STEEL,0,0,0,14,16,1,24)
        tube(CHROME,[(0,-6,0),(59,-35,-10)],4,12)
        tube(BLACK,[(47,-29,-8),(72,-41,-12)],10,16)


@product
def split_ac():
    face(GREY,0,0,151,774,266,24,19)
    face(WHITE,0,-86,151,809,294,161,32,4,7)
    for s in S:
        face(WHITE,397*s,-87,150,22,299,173,10,3,5)
    face(INK,0,-166,54,725,75,12,9)
    face(DARK,0,-173,57,713,66,9,12)
    for i in range(16):
        with frame(i*44-330,-181,52,rz=-16):
            box(BLACK,0,0,0,3,37,54,1)
    for j in S:
        with frame(0,-190,48+j*16,rx=13):box(WHITE,0,0,0,729,47,5,2)
    face(GREY,0,-173,186,786,212,21,8)
    with frame(0,-178,189,-4):
        face(WHITE,0,0,0,789,216,50,15,4,6)
        face(STEEL,0,-23,-101,760,6,6,2)
        face(GLASS,313,-25,-52,89,47,2,18,.75,7)
        clock(309,-26.15,-52,23,LIGHT,'22')
        mark(GREEN,347,-26.15,-61,5,3)
        mark(SILVER,0,-25.15,-87,43,4)
    for i in range(6):print_panel(GREY,0,-29-i*20,298.15,709,10,4)
    for i in range(12):box(WHITE,(i-5.5)*59,-79,298.4,4,124,2,1)
    for i in S:box(WHITE,i*331,-49,28,45,80,56,8)

@product
def panel_radiator():
    for s in S:
        box(STEEL,s*314,-7,301,52,52,501)
        box(WHITE,0,-38-66*(s>0),300,1000,21,597,5)
    for i in range(29):
        x=34*(i-14)
        face(WHITE,x,-116,301,26,550,11,10,3,4)
        box(SILVER,x,-71,300,2.5,56,550,1)
    box(WHITE,0,-71,596,1000,90,8,4)
    vents(0,-71,600.13,75,13,56,6,GREY)
    for s in S:
        box(WHITE,496*s,-71,300,9,86,593,3)
        with frame(500*s,-67,529,ry=s*90):
            disc(STEEL,0,0,13,21,30,2,12)
            if s>0:
                disc(MILK,0,0,64,26,74,3,36)
                disc(GREY,0,0,34,27,6,1,30)
                for i in range(16):
                    with frame(rz=22.5*i):box(MILK,26,0,69,3,4,44,1,.7,1)
    for s in S:box(WHITE,443*s,-71,19,25,64,38,4)

@product
def oil_heater():
    for s in S:
        box(GREY,134*s,0,62,35,268,14,5)
        for j in S:
            button(INK,s*134,j*107,25,25,21,3,24)
            button(GREY,s*134,107*j-11,25,16,5,2,16)
            box(STEEL,134*s,107*j,48,13,24,26)
        box(WHITE,134*s,0,85,39,61,36,5)
    for i in range(10):
        x=i*34-184
        box(WHITE,x,0,346,16,153,531,7,3,4)
        box(WHITE,x,0,346,25,84,526,10,4,4)
    for z in (117,573):tube(WHITE,[(-188,0,z),(161,0,z)],28,24)
    box(WHITE,181,0,342,95,166,535,21,4,6)
    face(GREY,181,-83,453,72,259,9,21)
    for z in (416,494):knob(181,-88,z,26,22,MILK)
    face(BLACK,181,-89,357,38,24,7,4)
    mark(AMBER,181,-92.7,357,23,6)
    for i in range(7):mark(GREY,181,-83.2,136+i*13,61,5)
    with frame(228.6,0,0,rz=90):
        face(GREY,0,0,558,116,45,7,14)
        face(WHITE,0,-6,573,120,17,13,5)

@product
def air_purifier():
    disc(INK,0,0,12,118,24,4,48)
    lathe(WHITE,0,0,0,[(116,19),(129,26),(135,41),(135,435),(131,464),(120,480)],64)
    disc(DARK,0,0,479,121,7,2,56)
    for r in range(51,120,11):ring(SILVER,0,0,483,r,2.2,56,6)
    for i in range(8):
        with frame(rz=i*45):box(GREY,78,0,482.35,83,3,4,1,.5,1)
    disc(GLASS,0,0,484,46,7,2,48)
    ring(GREEN,0,0,487,40,1.8,40,6)
    for i in range(3):disc(SILVER,(i-1)*18,0,488,4,1.2,0,16)
    for i in range(76):
        with frame(rz=i*360/76):
            face(SILVER,0,-135,166,4,220,1,2,0,2)
    button(GLASS,0,-133,364,32,12,2,40)
    clock(0,-139.2,364,18,BLUE,'08')
    rim(GREEN,0,-139,364,27,1.2,36,5)

@product
def dehumidifier():
    for s in S:
        for t in S:button(INK,125*s,79*t,18,18,23,2,20)
    box(WHITE,0,0,265,333,226,495,41,4,8)
    box(SILVER,0,0,205,334,227,6,40,2,7)
    face(WHITE,0,-110,114,285,170,17,15,3,5)
    face(GREY,0,-118,119,24,121,4,12)
    face(SMOKE,0,-120,119,18,111,2,9)
    mark(NAVY,0,-121.2,94,11,54,5)
    face(GREY,0,-112,419,176,36,6,14)
    face(WHITE,0,-118,431,179,14,13,6)
    for s in S:
        with frame(166.65*s,0,0,rz=s*90):
            for i in range(18):mark(GREY,0,0,242+i*8,131,3)
    box(DARK,0,27,512,267,117,5,18)
    for i in range(7):
        with frame(0,-17+i*15,518,rx=28):box(WHITE,0,0,0,244,14,3,1.4)
    print_panel(GLASS,0,-69,512.7,110,37,8)
    with frame(0,-69,512.86,-90):clock(0,0,0,20,GREEN,'58')
    for s in S:
        for i in range(2):disc(SILVER,s*(81+i*30),-69,513,10,3,.8,20)

@product
def robot_vacuum():
    box(INK,0,157,3,263,184,6,15)
    box(WHITE,0,217,71,187,78,140,24,4,7)
    face(GLASS,0,178,67,142,68,6,12)
    mark(GREEN,0,177.8,123,31,3)
    for i in S:
        disc(INK,106*i,0,10,24,20,2,24)
        with frame(98*i,-103,10,rz=22*i):
            disc(DARK,0,0,0,19,7,1,16)
            for j in range(3):
                with frame(rz=j*120):tube(INK,[(0,0,0),(45,-53,-6)],4,8)
    disc(BLACK,0,0,25,167,29,3,48)
    disc(WHITE,0,0,56,174,49,4,48)
    disc(DARK,0,0,77,174.3,6,0,48)
    disc(WHITE,0,0,81,171,7,2,48)
    disc(SILVER,0,0,84,157,3,0,56)
    disc(WHITE,0,0,85,155,3,1,48)
    lathe(GLASS,0,0,0,[(173,39),(175,40),(175,51),(173,52)],72,True)
    for i in (-1,0,1):
        with frame(rz=i*51):face(BLACK,0,-174,46,39,21,5,8)
    disc(GREY,0,52,90.3,45,11,2,40)
    disc(BLACK,0,52,100,41,12,2,32)
    disc(WHITE,0,52,108,45,8,3,32)
    ring(GOLD,0,52,110,42,1,40,6)
    print_panel(GREY,0,-80,86.7,66,23,11)
    for s in S:disc(BLUE if s>0 else WHITE,s*16,-80,87,7,1.5,.5,16)


@product
def cordless_vacuum():
    box(GREY,0,36,1029,106,55,253,11)
    box(BLACK,0,-5,953,132,112,87,15)
    box(DARK,0,-29,948,90,117,49,9)
    box(BLACK,0,-73,34,262,119,56,17,4,6)
    tube(TEAL,[(-115,-120,30),(115,-120,30)],23,32)
    box(SMOKE,0,-110,43.7,245,61,38,14)
    for s in S:
        with frame(s*119,-120,30,ry=90):
            disc(DARK,0,0,0,24,14,2,24)
            disc(CORAL,0,0,8*s,15,4,1,20)
    box(AL,0,-134,59,225,12,5,2)
    for i in range(7):
        tube(GREY,[(-98+i*29,-143,29),(-87+i*29,-138,44),(-76+i*29,-123,53)],3,9)
    for s in S:
        with frame(128*s,-52,21,ry=90):
            disc(INK,0,0,0,21,12,2,24)
            disc(STEEL,0,0,6*s,12,3,.5,16)
    button(DARK,0,-54,70,43,61,2,36)
    disc(BLACK,0,-89,113,23,77,2,24)
    disc(TEAL,0,-89,502,18,711,1,32)
    for z in (154,837):
        disc(DARK,0,-89,z,22,48,2,28)
        button(CORAL,0,-110,z,7,4,1,16)
    disc(BLACK,0,-89,872,28,63,2,32)
    disc(DARK,0,-94,894,59,23,3,40)
    disc(SMOKE,0,-94,971,58,144,3,40)
    disc(STEEL,0,-94,987,32,117,2,28)
    for i in range(18):
        with frame(0,-94,0,rz=i*20):box(GREY,0,-32,999,5,3,76,1,.6,1)
    disc(GOLD,0,-94,1047,63,28,3,36)
    disc(TEAL,0,-94,1083,68,55,4,44)
    for i in range(9):
        with frame(0,-94,1037,rz=40*i):
            lathe(DARK,0,-48,0,[(9,-43),(13,-22),(15,2),(15,14)],16)
            disc(GOLD,0,-48,8,15.5,6,.7,16)
    disc(INK,0,-94,1060,67,6,1,40)
    disc(BLACK,0,-94,1117,59,19,2,36)
    for i in range(24):
        with frame(0,-94,0,rz=i*15):box(DARK,0,-59,1117,8,5,14,2,1,1)
    tube(BLACK,[(0,-62,1080),(0,0,1144),(0,-17,982)],17,14,27)
    for i in range(3):mark(GREEN,(i-1)*12,-162.15,1084,6,4)

def iron():
    with frame(0,0,0,90):
        for c,z in [(STEEL,0),(TEAL,-8)]:
            # Side rails taper to the pointed tip.
            p=[(64,0),(70,9),(69,85),(61,155),(40,213),(7,263),(0,267),
               (-7,263),(-40,213),(-61,155),(-69,85),(-70,9),(-64,0)]
            skin(c,[[(x*k,(y-130)*k+130,z+t) for x,y in p]
                    for k,t in [(.97,-9),(1,-7),(1,0),(.97,2)]])
        box(WHITE,0,94,-32,117,188,42,37,4,6)
        box(SMOKE,0,137,-59,90,141,41,38,4,6)
        box(WHITE,0,20.8,-80,108,40,95,13)
        for j in S:box(TEAL,j*49,56,-70,13,91,29,5)
        tube(WHITE,[(0,22,-112),(0,164,-112),(0,210,-36),(0,211,-6)],17,16,26)
        tube(TEAL,[(0,44,-119),(0,149,-119)],13,16)
        disc(GREY,0,90,-81,32,12,2,24)
        for s in S:
            for j in range(7):print_panel(DARK,s*(49-j*j*.55),26+30*j,2.15,5,10,2.5)
        with frame(54,56,-70,ry=90):disc(AMBER,0,0,2,5,3,.7,14)

@product
def ironing_board():
    for s in S:
        for t in S:
            tube(WHITE,[(-406*s,105*t+18*s,28),(375*s,105*t+18*s,853)],15,16)
        tube(STEEL,[(406*s,-199,20),(406*s,199,20)],17,20)
        for t in S:
            tube(INK,[(406*s,t*156,20),(406*s,t*208,20)],20,24)
            if s>0:
                button(GREY,0,125*t,457,24,75,2,24)
                button(DARK,0,163*t,457,13,5,1,16)
        tube(STEEL,[(s*371,-146,853),(s*371,146,853)],17,16)
    box(STEEL,54,0,869,1043,317,26,70,4,6)
    profile=[(-602,12),(-592,42),(-556,79),(-457,134),(-330,175),(-201,188),
             (516,188),(564,170),(580,146),(580,-146),(564,-170),(516,-188),
             (-201,-188),(-330,-175),(-457,-134),(-556,-79),(-592,-42),(-602,-12)]
    skin(TEAL,[[(x*k,y*k,z) for x,y in reversed(profile)]
               for k,z in [(.98,863),(1,873),(1,892),(.991,901),(.966,905)]])
    for a,b in zip(profile,profile[1:]+profile[:1]):
        tube(SILVER,[(*a,875),(*b,875)],3,8)
    for s in S:
        tube(STEEL,[(554,s*132,878),(679,s*132,878),(679,s*4,878)],7,12,31)
    for i in range(5):tube(STEEL,[(573,i*48-96,878),(680,i*48-96,878)],4,10)
    with frame(405,-58,904.7,rz=-28):iron()
    tube(INK,[(443,46,924),(544,89,943),(542,148,910),(390,147,909),(330,79,909),(384,43,909)],4,10,61)

@product
def water_heater():
    box(GREY,0,0,377,246,63,408,7)
    with frame(0,-213,0):
        lathe(WHITE,0,0,0,[(131,77),(170,88),(194,109),(202,143),(202,643),(199,666),(182,695),(152,710),(103,715)],60)
        disc(SILVER,0,0,113,197,6,1,56)
        disc(SILVER,0,0,669,198,6,1,56)
        face(GLASS,0,-199,258,106,171,21,29,4,6)
        clock(0,-209.7,292,27,BLUE,'55')
        knob(0,-210,218,28,17,AL)
        button(STEEL,0,-201,571,35,12,2,40)
        button(WHITE,0,-209,571,29,6,1,40)
        tube(RED,[(0,-213,571),(18,-213,582)],1.8,8)
        disc(GREY,0,0,76,103,18,2,40)
        for s in S:
            disc(STEEL,62*s,0,40,15,80,1,20)
            disc(NAVY if s>0 else RED,62*s,0,58,21,24,1,24)
            disc(GOLD,62*s,0,24,22,27,1,6)

@product
def hair_dryer():
    box(WHITE,0,0,141,108,32,212,16)
    box(GREY,0,-67,196,77,118,19,13)
    ring(DARK,0,-114,197,46,7,36)
    with frame(0,-116,236,ry=90):
        lathe(NAVY,0,0,0,[(42,-112),(51,-104),(53,-73),(50,-12),(40,51),(30,102)],40)
        disc(MESH,0,0,-112,42,7,1,36)
        ring(GOLD,0,0,-98,51,2,36)
        disc(DARK,0,0,107,31,19,2,36)
        loft(BLACK,0,0,[(114,57,56),(144,74,32),(151,75,29)],2.5,28)
        print_panel(INK,0,0,151.12,65,19,9)
    with frame(-14,-116,201,ry=10):
        disc(NAVY,0,0,-74,19,157,3,28)
        disc(BLACK,0,0,-157,13,21,2,20)
        for i in S:face(GOLD,0,-19,-72+17*i,15,21,6,4)
        mark(BLUE,0,-19.2,-111,5,2)
    tube(INK,[(-43,-116,39),(-49,-116,2.885),(24,-113,2.885),(41,-25,49),(39,-8,82)],3,10,24)

def blade(m,length,width,sweep,thick):
    rings=[]
    for t,k in [(0,.38),(.21,.72),(.54,1),(.85,.93),(.97,.65),(1,.23)]:
        a=.38-.26*t
        w=width*k
        rings.append([(t*length,sweep*t*t+u*cos(a)-v*sin(a),u*sin(a)+v*cos(a))
                      for u,v in corners(w,thick,thick*.46,3)])
    skin(m,rings)

@product
def pedestal_fan():
    disc(GREY,0,0,8,167,16,4,56)
    lathe(WHITE,0,0,0,[(165,12),(167,18),(161,24),(135,29),(48,34),(25,40)],56)
    disc(WHITE,0,0,319,18,575,2,32)
    disc(SILVER,0,0,599,21,34,2,32)
    disc(AL,0,0,746,14,291,2,28)
    disc(WHITE,0,0,887,23,81,3,32)
    for i in range(4):disc(GREEN if not i else SILVER,(i-1.5)*26,-96,31,7,9,1,16)
    button(WHITE,0,-5,955,67,132,4,48)
    with frame(0,-108,955,94):
        disc(WHITE,0,0,-54,45,68,3)
        disc(GREY,0,0,-8,35,50,2)
        for i in range(7):
            with frame(rz=360*i/7):blade(SILVER,169,85,24,4)
        ring(WHITE,0,0,0,186,8,72)
        for s in S:
            for r in (68,124,171):ring(WHITE,0,0,s*(54-r*.179),r,1.9,56,6)
            for i in range(44):
                with frame(rz=i*360/44):
                    tube(WHITE,[(26,0,s*49),(101,5,s*38),(167,11,s*25),(185,14,0)],1.55,6)
        disc(WHITE,0,0,48,41,15,3,48)
        disc(SILVER,0,0,56,32,4,1,40)

@product
def ceiling_fan():
    disc(DARK,0,0,314,74,44,4,40)
    lathe(DARK,0,0,0,[(19,265),(46,271),(70,287),(74,296)],44)
    disc(DARK,0,0,218,14,128,2,28)
    disc(GOLD,0,0,167,31,32,2,32)
    lathe(DARK,0,0,0,[(97,51),(123,67),(129,96),(126,124),(106,144),(47,158),(29,160)],56)
    ring(GOLD,0,0,68,121,3,56,6)
    for i in range(5):
        with frame(z=99,rz=i*72+28):
            with frame(55,0,0,ry=-3,rx=3):blade(WOOD,557,141,72,14)
            box(DARK,123,0,-10,105,51,25,12,3,5)
            for s in S:disc(GOLD,154,s*13,-23,5,5,1,16)
    disc(DARK,0,0,52,111,26,4,48)
    lathe(LIGHT,0,0,0,[(43,0),(72,5),(96,16),(104,28),(104,43)],56)


@product
def range_hood():
    box(STEEL,0,0,34,898,492,62,6,3,5)
    box(DARK,0,0,6,883,474,8,6)
    for s in S:
        box(STEEL,195*s,22,4,366,313,4.6,6)
        # The underside is visible from counter height.
        with frame(s*195,22,1.59,rx=180):
            vents(0,0,0,33,10,292,5,GREY)
            box(DARK,0,108,.39,61,24,2.4,4)
        disc(DARK,s*306,-186,4,33,6,1,32)
        disc(LIGHT,s*306,-186,1.9,27,3.8,1,32)
    face(GLASS,0,-246,32,895,51,5,4)
    for i in range(5):
        button(DARK,i*34-68,-249,32,10,4,1,16)
        button(AL,i*34-68,-251,32,8,3,1,16)
    mark(BLUE,108,-248.7,32,9,4)
    loft(STEEL,0,0,[(61,844,458,0,7),(69,798,438,0,17),(131,331,292,0,99),(148,288,270,0,110)],10,48)
    box(STEEL,0,113,352,283,266,424,6)
    box(DARK,0,113,555,279,262,22,6)
    box(STEEL,0,115,628,274,260,157,5)
    for s in S:
        with frame(s*137.14,114,0,rz=s*90):
            for j in range(8):mark(GREY,0,0,615+9*j,181,4)

@product
def kitchen_scale():
    feet(69,78,8,3)
    box(TEAL,0,0,12,184,222,19,19,4,6)
    box(DARK,0,19,23,168,170,6,17,2,6)
    box(STEEL,0,19,28,182,178,8,18,2,6)
    box(GLASS,0,-88,21,75,29,3,5,.8)
    with frame(0,-88,22.68,-90):clock(15,0,0,14,LIGHT,'0')
    for s in S:
        disc(DARK,s*61,-88,21,11,3,1,24)
        disc(AL,s*61,-88,22,9.6,2,1,24)
        print_panel(DARK,s*61,-88,23.2,8,1.6)
    print_panel(DARK,61,-88,23.3,1.6,8)

@product
def toothbrush():
    disc(GREY,0,0,2,29,4,.8,32)
    lathe(WHITE,0,0,0,[(28,3),(30,5),(28,12),(22,17),(16,18)],36)
    lathe(TEAL,0,0,0,[(11,16),(14,18),(15,26),(15,96),(13,140),(11,154)],32)
    disc(GOLD,0,0,154,11,4,.7,32)
    lathe(WHITE,0,0,0,[(10.8,155),(10,162),(5,189),(4,222),(3,228)],24)
    face(WHITE,0,-1,220,12,29,9,6,2,5)
    for j in range(6):
        for i in range(3):
            h=11-2*(j in (2,3))
            button(TEAL if i==1 or j in (0,5) else MILK,(i-1)*3.5,-5-h*.5,211+j*3.65,1.56,h+.6,.5,10)
    button(DARK,0,-13.5,112,7,3,1,20)
    button(WHITE,0,-15.2,112,5.7,2,.7,20)
    for i in range(3):mark(GREEN,0,-15.16,53+i*6,3,2)
    tube(WHITE,[(0,24,6),(0,69,1.65),(39,89,1.65),(93,62,1.65)],1.65,10,27)
    with frame(93,62,2.6,rz=-26):
        box(WHITE,4,0,0,14,8,5,2)
        box(STEEL,13,0,0,7,7,3,1)

@product
def humidifier():
    disc(INK,0,0,4,77,8,2,36)
    lathe(MILK,0,0,0,[(76,7),(87,11),(93,27),(93,98),(90,104)],48)
    ring(AMBER,0,0,101,90,2,44,6)
    lathe('glass clear',0,0,0,[(89,103),(92,111),(88,217),(83,230),(73,236)],48)
    disc('water',0,0,143,86,79,2,44)
    disc(SILVER,0,0,168,23,132,2,28)
    lathe(MILK,0,0,0,[(81,227),(84,233),(83,241),(73,247),(39,250)],48)
    disc(TEAL,0,0,250,38,6,1,32)
    print_panel(INK,0,-13,253.15,32,8,4)
    knob(0,-93,55,21,13,AL)
    mark(GREEN,0,-93.15,88,7,2)

@product
def headphones():
    box(INK,0,0,4,149,114,8,28,2,6)
    box(OAK,0,0,12,151,115,14,27,4,6)
    box(DARK,0,0,140,23,14,249,7)
    box(OAK,0,0,264,60,67,18,9)
    arch=[(92*cos(t),0,178+105*sin(t)) for t in np.linspace(0,pi,27)]
    # Flat spring band and a shorter padded cradle.
    def band(m,pts,w,h):
        rings=[]
        for i,v in enumerate(pts):
            t=(i/(len(pts)-1))*pi
            rings.append([(v[0]-a*cos(t),b,v[2]-a*sin(t)) for a,b in corners(h,w,h*.44,2)])
        skin(m,[r[::-1] for r in rings])
    band(DARK,arch,33,6)
    band(INK,[(87*cos(t),0,177+99*sin(t)) for t in np.linspace(0,pi,25)],38,12)
    for s in S:
        with frame(90*s,0,132,ry=s*90):
            disc(DARK,0,0,-1,47,19,3,32)
            disc(NAVY,0,0,10,43,12,3,32)
            ring(GOLD,0,0,15,38,1.3,36,6)
            disc(MESH,0,0,-12,35,8,2,26)
            ring(INK,0,0,-21,37,12,30,9)
        for t in S:
            tube(DARK,[(92*s,0,190),(92*s,t*50,165),(92*s,t*47,131)],4,10,15)
            button(STEEL,92*s,t*47,131,6,10,.8,14)
    box(DARK,0,0,258,21,20,18,5)

@product
def bedside_clock():
    feet(62,26,7,5)
    box(OAK,0,0,53,177,89,97,13,4,6)
    face(DARK,0,-44,53,168,88,8,13,2,6)
    face(GLASS,0,-48,53,162,83,3,11,1,5)
    clock(0,-49.7,54,34,AMBER)
    for i in range(3):mark(AMBER,54+i*6,-49.7,83,3,2)
    box(DARK,0,-18,102,90,23,4,9)
    box(GREY,0,-18,104,86,19,4,8)
    for s in S:
        disc(DARK,65*s,-18,102,9,3,1,20)
        print_panel(SILVER,s*65,-18,103.7,9,1.6)
    print_panel(SILVER,65,-18,103.8,1.6,9)
    vents(0,15,101.65,24,4,21,1.6)
    with frame(88.65,0,52,rz=90):
        for i in S:mark(DARK,14*i,0,0,18,8,2)

