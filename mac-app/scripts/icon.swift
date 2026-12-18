import AppKit
let output = CommandLine.arguments[1]
for (name, size) in [("icon_16x16",16),("icon_16x16@2x",32),("icon_32x32",32),("icon_32x32@2x",64),("icon_128x128",128),("icon_128x128@2x",256),("icon_256x256",256),("icon_256x256@2x",512),("icon_512x512",512),("icon_512x512@2x",1024)] {
 let bitmap = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:size,pixelsHigh:size,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
 NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep:bitmap); let scale = CGFloat(size)/1024; NSGraphicsContext.current?.cgContext.scaleBy(x:scale,y:scale)
 NSColor(calibratedRed:0.17,green:0.37,blue:0.91,alpha:1).setFill(); NSBezierPath(roundedRect:NSRect(x:54,y:54,width:916,height:916),xRadius:200,yRadius:200).fill()
 NSColor.white.setFill(); NSBezierPath(roundedRect:NSRect(x:240,y:250,width:544,height:524),xRadius:32,yRadius:32).fill(); NSColor(calibratedRed:0.17,green:0.37,blue:0.91,alpha:1).setStroke(); let middle = NSBezierPath(); middle.move(to:NSPoint(x:512,y:250)); middle.line(to:NSPoint(x:512,y:774)); middle.lineWidth=22;middle.stroke()
 NSColor(calibratedRed:0.72,green:0.80,blue:1,alpha:1).setStroke(); for x in [292,558] { for y in [620,548,476] { let line=NSBezierPath();line.move(to:NSPoint(x:x,y:y));line.line(to:NSPoint(x:x+160,y:y));line.lineWidth=13;line.stroke() } }
 NSGraphicsContext.restoreGraphicsState();try bitmap.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:output+"/"+name+".png"))
}
