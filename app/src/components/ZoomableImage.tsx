import { Text, TouchableOpacity, View } from "react-native";
import {
    Gesture,
    GestureDetector,
    GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from "react-native-reanimated";

type Props = { uri: string; onClose: () => void };

/** Full-screen pinch/pan/double-tap-to-zoom image viewer. */
export default function ZoomableImage({ uri, onClose }: Props) {
    const scale = useSharedValue(1);
    const savedScale = useSharedValue(1);
    const translateX = useSharedValue(0);
    const translateY = useSharedValue(0);
    const savedTranslateX = useSharedValue(0);
    const savedTranslateY = useSharedValue(0);

    const resetZoom = () => {
        scale.value = withSpring(1);
        savedScale.value = 1;
        translateX.value = withSpring(0);
        translateY.value = withSpring(0);
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
    };

    const pinch = Gesture.Pinch()
        .onUpdate((e) => {
            scale.value = Math.max(1, savedScale.value * e.scale);
        })
        .onEnd(() => {
            savedScale.value = scale.value;
            if (scale.value < 1) resetZoom();
        });

    const pan = Gesture.Pan()
        .onUpdate((e) => {
            translateX.value = savedTranslateX.value + e.translationX;
            translateY.value = savedTranslateY.value + e.translationY;
        })
        .onEnd(() => {
            savedTranslateX.value = translateX.value;
            savedTranslateY.value = translateY.value;
        });

    const doubleTap = Gesture.Tap()
        .numberOfTaps(2)
        .onEnd(() => {
            if (scale.value > 1) {
                resetZoom();
            } else {
                scale.value = withSpring(2.5);
                savedScale.value = 2.5;
            }
        });

    const composed = Gesture.Simultaneous(pinch, pan, doubleTap);

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [
            { translateX: translateX.value },
            { translateY: translateY.value },
            { scale: scale.value },
        ],
    }));

    return (
        <GestureHandlerRootView style={{ flex: 1, backgroundColor: "black" }}>
            <View style={{ flex: 1 }}>
                <TouchableOpacity
                    style={{ position: "absolute", top: 40, right: 20, zIndex: 1 }}
                    onPress={onClose}
                >
                    <Text style={{ color: "white", fontSize: 16 }}>Close</Text>
                </TouchableOpacity>
                <GestureDetector gesture={composed}>
                    <Animated.Image
                        source={{ uri }}
                        style={[{ width: "100%", height: "100%" }, animatedStyle]}
                        resizeMode="contain"
                    />
                </GestureDetector>
            </View>
        </GestureHandlerRootView>
    );
}